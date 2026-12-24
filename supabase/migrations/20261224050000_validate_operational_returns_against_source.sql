-- Enforce source-linked, non-over-returning sales and purchase returns.
-- This is an additive server-side guard. It does not change RLS, Auth, or existing data.

CREATE OR REPLACE FUNCTION public.erp_validate_operational_return_source()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_source_id uuid;
  v_source_company_id uuid;
  v_source_party_id uuid;
  v_source_type text;
  v_source_status text;
  v_item_id uuid;
  v_requested_quantity numeric;
  v_original_quantity numeric;
  v_already_returned numeric;
  v_line_count integer := 0;
BEGIN
  -- Only validate the transition that posts a draft return. The existing posting
  -- RPCs own the rest of the stock/accounting transaction.
  IF NEW.status IS DISTINCT FROM 'posted'
     OR NEW.document_type IS DISTINCT FROM 'return' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IS NOT DISTINCT FROM 'posted' THEN
      RETURN NEW;
    END IF;
  END IF;

  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يلزم تسجيل الدخول لترحيل المرتجع'
      USING ERRCODE = '28000';
  END IF;

  IF COALESCE(cardinality(NEW.source_document_ids), 0) <> 1
     OR NEW.source_document_ids[1] IS NULL THEN
    RAISE EXCEPTION 'يجب ربط المرتجع بمستند أصلي واحد فقط'
      USING ERRCODE = '23514';
  END IF;

  v_source_id := NEW.source_document_ids[1];

  IF TG_TABLE_NAME = 'erp_sales_documents' THEN
    SELECT d.company_id, d.customer_id, d.document_type, d.status
      INTO v_source_company_id, v_source_party_id, v_source_type, v_source_status
    FROM public.erp_sales_documents AS d
    WHERE d.id = v_source_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'مستند البيع الأصلي غير موجود'
        USING ERRCODE = '23503';
    END IF;

    IF v_source_company_id IS DISTINCT FROM NEW.company_id
       OR v_source_party_id IS DISTINCT FROM NEW.customer_id
       OR v_source_status IS DISTINCT FROM 'posted'
       OR v_source_type NOT IN ('delivery', 'invoice') THEN
      RAISE EXCEPTION 'مستند البيع الأصلي يجب أن يكون مرحلًا ومن نفس المنشأة والعميل'
        USING ERRCODE = '23514';
    END IF;

    FOR v_item_id, v_requested_quantity IN
      SELECT l.item_id,
             SUM(COALESCE(l.base_quantity, l.quantity * l.conversion_factor))::numeric
      FROM public.erp_sales_lines AS l
      WHERE l.document_id = NEW.id
      GROUP BY l.item_id
    LOOP
      v_line_count := v_line_count + 1;

      SELECT COALESCE(SUM(COALESCE(l.base_quantity, l.quantity * l.conversion_factor)), 0)
        INTO v_original_quantity
      FROM public.erp_sales_lines AS l
      WHERE l.document_id = v_source_id
        AND l.item_id = v_item_id;

      IF v_original_quantity <= 0 THEN
        RAISE EXCEPTION 'الصنف رقم % غير موجود بكمية صالحة في مستند البيع الأصلي', v_item_id
          USING ERRCODE = '23514';
      END IF;

      SELECT COALESCE(SUM(COALESCE(rl.base_quantity, rl.quantity * rl.conversion_factor)), 0)
        INTO v_already_returned
      FROM public.erp_sales_documents AS rd
      JOIN public.erp_sales_lines AS rl ON rl.document_id = rd.id
      WHERE rd.company_id = NEW.company_id
        AND rd.customer_id = NEW.customer_id
        AND rd.document_type = 'return'
        AND rd.status = 'posted'
        AND rd.source_document_ids @> ARRAY[v_source_id]::uuid[]
        AND rd.id <> NEW.id
        AND rl.item_id = v_item_id;

      IF v_requested_quantity <= 0
         OR v_already_returned + v_requested_quantity > v_original_quantity + 0.000001 THEN
        RAISE EXCEPTION 'كمية المرتجع للصنف تتجاوز الكمية المتبقية من مستند البيع الأصلي'
          USING ERRCODE = '23514';
      END IF;
    END LOOP;

  ELSIF TG_TABLE_NAME = 'erp_purchase_documents' THEN
    SELECT d.company_id, d.supplier_id, d.document_type, d.status
      INTO v_source_company_id, v_source_party_id, v_source_type, v_source_status
    FROM public.erp_purchase_documents AS d
    WHERE d.id = v_source_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'مستند الشراء الأصلي غير موجود'
        USING ERRCODE = '23503';
    END IF;

    IF v_source_company_id IS DISTINCT FROM NEW.company_id
       OR v_source_party_id IS DISTINCT FROM NEW.supplier_id
       OR v_source_status IS DISTINCT FROM 'posted'
       OR v_source_type NOT IN ('receipt', 'invoice') THEN
      RAISE EXCEPTION 'مستند الشراء الأصلي يجب أن يكون مرحلًا ومن نفس المنشأة والمورد'
        USING ERRCODE = '23514';
    END IF;

    FOR v_item_id, v_requested_quantity IN
      SELECT l.item_id,
             SUM(COALESCE(l.base_quantity, l.quantity * l.conversion_factor))::numeric
      FROM public.erp_purchase_lines AS l
      WHERE l.document_id = NEW.id
      GROUP BY l.item_id
    LOOP
      v_line_count := v_line_count + 1;

      SELECT COALESCE(SUM(COALESCE(l.base_quantity, l.quantity * l.conversion_factor)), 0)
        INTO v_original_quantity
      FROM public.erp_purchase_lines AS l
      WHERE l.document_id = v_source_id
        AND l.item_id = v_item_id;

      IF v_original_quantity <= 0 THEN
        RAISE EXCEPTION 'الصنف رقم % غير موجود بكمية صالحة في مستند الشراء الأصلي', v_item_id
          USING ERRCODE = '23514';
      END IF;

      SELECT COALESCE(SUM(COALESCE(rl.base_quantity, rl.quantity * rl.conversion_factor)), 0)
        INTO v_already_returned
      FROM public.erp_purchase_documents AS rd
      JOIN public.erp_purchase_lines AS rl ON rl.document_id = rd.id
      WHERE rd.company_id = NEW.company_id
        AND rd.supplier_id = NEW.supplier_id
        AND rd.document_type = 'return'
        AND rd.status = 'posted'
        AND rd.source_document_ids @> ARRAY[v_source_id]::uuid[]
        AND rd.id <> NEW.id
        AND rl.item_id = v_item_id;

      IF v_requested_quantity <= 0
         OR v_already_returned + v_requested_quantity > v_original_quantity + 0.000001 THEN
        RAISE EXCEPTION 'كمية مرتجع الشراء للصنف تتجاوز الكمية المتبقية من مستند الشراء الأصلي'
          USING ERRCODE = '23514';
      END IF;
    END LOOP;
  ELSE
    RAISE EXCEPTION 'نوع المستند غير مدعوم للتحقق من المرتجعات'
      USING ERRCODE = '22023';
  END IF;

  IF v_line_count = 0 THEN
    RAISE EXCEPTION 'لا يمكن ترحيل مرتجع بلا بنود أصناف'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.erp_validate_operational_return_source() IS
  'Validates that every posted operational return is linked to one posted source document from the same company and party, and prevents cumulative returned base quantities from exceeding the original per-item quantities.';

DROP TRIGGER IF EXISTS trg_erp_validate_sales_return_source ON public.erp_sales_documents;
CREATE TRIGGER trg_erp_validate_sales_return_source
BEFORE INSERT OR UPDATE OF status ON public.erp_sales_documents
FOR EACH ROW
WHEN (NEW.document_type = 'return' AND NEW.status = 'posted')
EXECUTE FUNCTION public.erp_validate_operational_return_source();

DROP TRIGGER IF EXISTS trg_erp_validate_purchase_return_source ON public.erp_purchase_documents;
CREATE TRIGGER trg_erp_validate_purchase_return_source
BEFORE INSERT OR UPDATE OF status ON public.erp_purchase_documents
FOR EACH ROW
WHEN (NEW.document_type = 'return' AND NEW.status = 'posted')
EXECUTE FUNCTION public.erp_validate_operational_return_source();


-- Keep the validated source identity immutable after posting.
CREATE OR REPLACE FUNCTION public.erp_guard_posted_return_header_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
BEGIN
  IF OLD.document_type = 'return' AND OLD.status = 'posted' THEN
    IF TG_TABLE_NAME = 'erp_sales_documents' THEN
      IF NEW.company_id IS DISTINCT FROM OLD.company_id
         OR NEW.document_type IS DISTINCT FROM OLD.document_type
         OR NEW.source_document_ids IS DISTINCT FROM OLD.source_document_ids
         OR NEW.customer_id IS DISTINCT FROM OLD.customer_id THEN
        RAISE EXCEPTION 'لا يمكن تغيير مصدر أو هوية مرتجع مرحّل'
          USING ERRCODE = '23514';
      END IF;
    ELSE
      IF NEW.company_id IS DISTINCT FROM OLD.company_id
         OR NEW.document_type IS DISTINCT FROM OLD.document_type
         OR NEW.source_document_ids IS DISTINCT FROM OLD.source_document_ids
         OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id THEN
        RAISE EXCEPTION 'لا يمكن تغيير مصدر أو هوية مرتجع مرحّل'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_erp_guard_posted_sales_return_header ON public.erp_sales_documents;
CREATE TRIGGER trg_erp_guard_posted_sales_return_header
BEFORE UPDATE ON public.erp_sales_documents
FOR EACH ROW
EXECUTE FUNCTION public.erp_guard_posted_return_header_changes();

DROP TRIGGER IF EXISTS trg_erp_guard_posted_purchase_return_header ON public.erp_purchase_documents;
CREATE TRIGGER trg_erp_guard_posted_purchase_return_header
BEFORE UPDATE ON public.erp_purchase_documents
FOR EACH ROW
EXECUTE FUNCTION public.erp_guard_posted_return_header_changes();

-- Prevent changing posted return lines after the source/quantity check has passed.
CREATE OR REPLACE FUNCTION public.erp_guard_posted_return_lines()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_document_id uuid;
  v_is_posted_return boolean;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_document_id := OLD.document_id;
    IF TG_TABLE_NAME = 'erp_sales_lines' THEN
      SELECT (d.document_type = 'return' AND d.status = 'posted')
        INTO v_is_posted_return
      FROM public.erp_sales_documents AS d WHERE d.id = v_document_id;
    ELSE
      SELECT (d.document_type = 'return' AND d.status = 'posted')
        INTO v_is_posted_return
      FROM public.erp_purchase_documents AS d WHERE d.id = v_document_id;
    END IF;
    IF COALESCE(v_is_posted_return, false) THEN
      RAISE EXCEPTION 'لا يمكن تعديل بنود مرتجع مرحّل'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_document_id := NEW.document_id;
    IF TG_TABLE_NAME = 'erp_sales_lines' THEN
      SELECT (d.document_type = 'return' AND d.status = 'posted')
        INTO v_is_posted_return
      FROM public.erp_sales_documents AS d WHERE d.id = v_document_id;
    ELSE
      SELECT (d.document_type = 'return' AND d.status = 'posted')
        INTO v_is_posted_return
      FROM public.erp_purchase_documents AS d WHERE d.id = v_document_id;
    END IF;
    IF COALESCE(v_is_posted_return, false) THEN
      RAISE EXCEPTION 'لا يمكن تعديل بنود مرتجع مرحّل'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_erp_guard_posted_sales_return_lines ON public.erp_sales_lines;
CREATE TRIGGER trg_erp_guard_posted_sales_return_lines
BEFORE INSERT OR UPDATE OR DELETE ON public.erp_sales_lines
FOR EACH ROW
EXECUTE FUNCTION public.erp_guard_posted_return_lines();

DROP TRIGGER IF EXISTS trg_erp_guard_posted_purchase_return_lines ON public.erp_purchase_lines;
CREATE TRIGGER trg_erp_guard_posted_purchase_return_lines
BEFORE INSERT OR UPDATE OR DELETE ON public.erp_purchase_lines
FOR EACH ROW
EXECUTE FUNCTION public.erp_guard_posted_return_lines();
