-- Free isolated PostgreSQL acceptance; no Supabase branch or production database is used.
CREATE SCHEMA auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.erp_sales_documents (
 id uuid PRIMARY KEY, company_id uuid NOT NULL, customer_id uuid,
 document_type text NOT NULL, status text NOT NULL, source_document_ids uuid[]
);
CREATE TABLE public.erp_purchase_documents (
 id uuid PRIMARY KEY, company_id uuid NOT NULL, supplier_id uuid,
 document_type text NOT NULL, status text NOT NULL, source_document_ids uuid[]
);
CREATE TABLE public.erp_sales_lines (
 id bigserial PRIMARY KEY, document_id uuid NOT NULL, item_id uuid NOT NULL,
 quantity numeric NOT NULL, conversion_factor numeric NOT NULL DEFAULT 1, base_quantity numeric
);
CREATE TABLE public.erp_purchase_lines (LIKE public.erp_sales_lines INCLUDING ALL);

\i supabase/migrations/20261224050000_validate_operational_returns_against_source.sql
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);

DO $$
DECLARE
 c uuid := '10000000-0000-4000-8000-000000000001';
 p uuid := '20000000-0000-4000-8000-000000000001';
 item uuid := '30000000-0000-4000-8000-000000000001';
 src uuid := '40000000-0000-4000-8000-000000000001';
 r1 uuid := '50000000-0000-4000-8000-000000000001';
 r2 uuid := '50000000-0000-4000-8000-000000000002';
 r3 uuid := '50000000-0000-4000-8000-000000000003';
 bad uuid := '50000000-0000-4000-8000-000000000004';
BEGIN
 -- Sales: valid partial return; drafts/cancelled do not consume capacity.
 INSERT INTO erp_sales_documents VALUES (src,c,p,'invoice','posted',NULL);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES (src,item,10,1,10);
 INSERT INTO erp_sales_documents VALUES (r1,c,p,'return','draft',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES (r1,item,4,1,4);
 UPDATE erp_sales_documents SET status='posted' WHERE id=r1;

 -- A posted return cannot have its validated source or quantities changed afterward.
 BEGIN
   UPDATE erp_sales_documents SET source_document_ids=ARRAY['70000000-0000-4000-8000-000000000001']::uuid[] WHERE id=r1;
   RAISE EXCEPTION 'FAIL: posted return source was mutable';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
   UPDATE erp_sales_lines SET base_quantity=5 WHERE document_id=r1;
   RAISE EXCEPTION 'FAIL: posted return lines were mutable';
 EXCEPTION WHEN check_violation THEN NULL;
 END;

 INSERT INTO erp_sales_documents VALUES (r2,c,p,'return','cancelled',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES (r2,item,10,1,10);
 INSERT INTO erp_sales_documents VALUES (r3,c,p,'return','draft',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES (r3,item,6,1,3),(r3,item,6,1,3);
 UPDATE erp_sales_documents SET status='posted' WHERE id=r3;
 -- Aggregate duplicate lines and previous posted returns: total is exactly 10.
 INSERT INTO erp_sales_documents VALUES (bad,c,p,'return','draft',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES (bad,item,1,1,1);
 BEGIN
   UPDATE erp_sales_documents SET status='posted' WHERE id=bad;
   RAISE EXCEPTION 'FAIL: cumulative over-return was accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 -- Wrong party/company, invalid source, missing source, and no-lines are rejected.
 INSERT INTO erp_sales_documents VALUES ('60000000-0000-4000-8000-000000000001',c,'20000000-0000-4000-8000-000000000002','return','draft',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity) VALUES ('60000000-0000-4000-8000-000000000001',item,1);
 BEGIN UPDATE erp_sales_documents SET status='posted' WHERE id='60000000-0000-4000-8000-000000000001'; RAISE EXCEPTION 'FAIL: wrong party accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO erp_sales_documents VALUES ('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',p,'return','draft',ARRAY[src]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity) VALUES ('60000000-0000-4000-8000-000000000002',item,1);
 BEGIN UPDATE erp_sales_documents SET status='posted' WHERE id='60000000-0000-4000-8000-000000000002'; RAISE EXCEPTION 'FAIL: wrong company accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO erp_sales_documents VALUES ('60000000-0000-4000-8000-000000000003',c,p,'return','draft',ARRAY['70000000-0000-4000-8000-000000000001']::uuid[]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity) VALUES ('60000000-0000-4000-8000-000000000003',item,1);
 BEGIN UPDATE erp_sales_documents SET status='posted' WHERE id='60000000-0000-4000-8000-000000000003'; RAISE EXCEPTION 'FAIL: missing source accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 INSERT INTO erp_sales_documents VALUES ('60000000-0000-4000-8000-000000000004',c,p,'return','draft',ARRAY[]::uuid[]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity) VALUES ('60000000-0000-4000-8000-000000000004',item,1);
 BEGIN UPDATE erp_sales_documents SET status='posted' WHERE id='60000000-0000-4000-8000-000000000004'; RAISE EXCEPTION 'FAIL: missing link accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO erp_sales_documents VALUES ('60000000-0000-4000-8000-000000000005',c,p,'return','draft',ARRAY[src]);
 BEGIN UPDATE erp_sales_documents SET status='posted' WHERE id='60000000-0000-4000-8000-000000000005'; RAISE EXCEPTION 'FAIL: empty return accepted'; EXCEPTION WHEN check_violation THEN NULL; END;

 -- Purchase side: posted receipt and supplier matching.
 INSERT INTO erp_purchase_documents VALUES ('80000000-0000-4000-8000-000000000001',c,p,'receipt','posted',NULL);
 INSERT INTO erp_purchase_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES ('80000000-0000-4000-8000-000000000001',item,5,2,10);
 INSERT INTO erp_purchase_documents VALUES ('80000000-0000-4000-8000-000000000002',c,p,'return','draft',ARRAY['80000000-0000-4000-8000-000000000001']::uuid[]);
 INSERT INTO erp_purchase_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES ('80000000-0000-4000-8000-000000000002',item,2,2,4);
 UPDATE erp_purchase_documents SET status='posted' WHERE id='80000000-0000-4000-8000-000000000002';
 INSERT INTO erp_purchase_documents VALUES ('80000000-0000-4000-8000-000000000003',c,'20000000-0000-4000-8000-000000000002','return','draft',ARRAY['80000000-0000-4000-8000-000000000001']::uuid[]);
 INSERT INTO erp_purchase_lines(document_id,item_id,quantity) VALUES ('80000000-0000-4000-8000-000000000003',item,1);
 BEGIN UPDATE erp_purchase_documents SET status='posted' WHERE id='80000000-0000-4000-8000-000000000003'; RAISE EXCEPTION 'FAIL: wrong supplier accepted'; EXCEPTION WHEN check_violation THEN NULL; END;

 -- Isolated source for the concurrent test: 10 original units, two competing returns of 6.
 INSERT INTO erp_sales_documents VALUES ('90000000-0000-4000-8000-000000000001',c,p,'delivery','posted',NULL);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES ('90000000-0000-4000-8000-000000000001',item,10,1,10);
 INSERT INTO erp_sales_documents VALUES ('90000000-0000-4000-8000-000000000002',c,p,'return','draft',ARRAY['90000000-0000-4000-8000-000000000001']::uuid[]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES ('90000000-0000-4000-8000-000000000002',item,6,1,6);
 INSERT INTO erp_sales_documents VALUES ('90000000-0000-4000-8000-000000000003',c,p,'return','draft',ARRAY['90000000-0000-4000-8000-000000000001']::uuid[]);
 INSERT INTO erp_sales_lines(document_id,item_id,quantity,conversion_factor,base_quantity) VALUES ('90000000-0000-4000-8000-000000000003',item,6,1,6);
END $$;
