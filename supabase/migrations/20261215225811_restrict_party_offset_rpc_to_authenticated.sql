revoke all on function public.erp_request_party_offset(uuid,numeric,text) from anon, public;
revoke all on function public.erp_approve_party_offset(uuid) from anon, public;
grant execute on function public.erp_request_party_offset(uuid,numeric,text) to authenticated;
grant execute on function public.erp_approve_party_offset(uuid) to authenticated;
