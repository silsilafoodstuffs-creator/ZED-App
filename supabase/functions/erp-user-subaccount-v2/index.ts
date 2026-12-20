import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const origins=new Set(["https://silsilafoodstuffs-creator.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
const h=(o:string|null)=>({"Access-Control-Allow-Origin":o&&origins.has(o)?o:"null","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
const out=(s:number,b:unknown,o:string|null)=>new Response(JSON.stringify(b),{status:s,headers:h(o)});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");if(req.method==="OPTIONS")return new Response("ok",{headers:h(origin)});
 if(req.method!=="POST")return out(405,{message:"طريقة الطلب غير مدعومة."},origin);
 if(!origin||!origins.has(origin))return out(403,{message:"مصدر الطلب غير مسموح."},origin);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();if(!token)return out(401,{message:"سجّل الدخول أولًا."},origin);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const caller=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
 const {data:authData,error:authError}=await caller.auth.getUser(token);if(authError||!authData.user)return out(401,{message:"جلسة الدخول غير صالحة."},origin);
 let b:Record<string,unknown>;try{const raw=await req.text();if(raw.length>16000)return out(413,{message:"حجم الطلب أكبر من المسموح."},origin);b=JSON.parse(raw);}catch{return out(400,{message:"بيانات الطلب غير صحيحة."},origin);}
 const company=String(b.company_id||""),parentId=String(b.parent_user_id||""),nameAr=String(b.child_name_ar||"").trim(),loginAlias=String(b.child_login_alias||"").trim(),userCode=String(b.user_code||"").trim(),login=String(b.login_username||"").trim().toLowerCase(),password=String(b.password||"");
 const keys=Array.isArray(b.permission_keys)?[...new Set(b.permission_keys.filter((x):x is string=>typeof x==="string"))].slice(0,500):[];
 if(!company||!parentId||!nameAr||!/^[A-Za-z][A-Za-z0-9._-]*$/.test(loginAlias)||!/^[A-Za-z0-9_-]{3,40}$/.test(userCode)||!/^[a-z][a-z0-9._-]*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(login)||password.length<8||password.length>128)return out(400,{message:"تحقق من معرّف الدخول وكود المستخدم واسم الدخول وكلمة المرور."},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:member,error:memberCheck}=await admin.from("erp_company_members").select("member_role,is_active").eq("company_id",company).eq("user_id",authData.user.id).eq("is_active",true).maybeSingle();
 if(memberCheck||!member)return out(403,{message:"لا توجد عضوية نشطة في المنشأة."},origin);
 const {data:parent,error:parentError}=await admin.from("erp_users").select("id,auth_user_id,is_active,login_username,user_type_id,classification_id,primary_activity_code,allowed_activity_codes").eq("id",parentId).eq("company_id",company).maybeSingle();
 if(parentError||!parent||!parent.is_active||!parent.auth_user_id||!parent.login_username)return out(404,{message:"سجل المستخدم الرئيسي غير صالح أو لا يملك اسم دخول."},origin);
 if(parent.auth_user_id!==authData.user.id&&!["owner","admin"].includes(member.member_role))return out(403,{message:"يجب أن تكون المستخدم الرئيسي أو مالك/مدير المنشأة."},origin);
 if(login!==`${loginAlias.toLowerCase()}.${String(parent.login_username).toLowerCase()}`)return out(400,{message:"اسم الدخول لا يطابق صيغة المستخدم الفرعي المحددة."},origin);
 const {data:parentRules,error:rulesError}=await admin.from("erp_user_permission_matrix").select("menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks").eq("company_id",company).eq("user_id",parentId).eq("can_access",true);
 if(rulesError)return out(503,{message:"تعذر قراءة صلاحيات المستخدم الرئيسي."},origin);
 const allowed=new Map((parentRules||[]).map(r=>[[r.menu_name,r.submenu_name||"",r.page_name].join("|"),r]));
 const inherited=keys.map(k=>allowed.get(k)).filter(Boolean);
 if(inherited.length!==keys.length)return out(400,{message:"الصلاحيات المختارة تتجاوز الصلاحيات المتاحة للمستخدم الرئيسي."},origin);
 const {data:dupeAlias,error:aliasError}=await admin.from("erp_users").select("id").ilike("login_username",login).maybeSingle();
 const {data:dupeCode,error:codeError}=await admin.from("erp_users").select("id").eq("company_id",company).eq("user_code",userCode).maybeSingle();
 if(aliasError||codeError||dupeAlias||dupeCode)return out(409,{message:"اسم الدخول أو كود المستخدم مستخدم بالفعل."},origin);
 const {data:child,error:childError}=await admin.from("erp_users").insert({company_id:company,user_code:userCode,name_ar:nameAr,name_en:null,username_short:null,login_username:login,user_type_id:parent.user_type_id,classification_id:parent.classification_id,parent_user_id:parentId,primary_activity_code:parent.primary_activity_code,allowed_activity_codes:parent.allowed_activity_codes||[],is_active:true,has_sub_warehouse:false}).select("id,name_ar,name_en,user_type_id,classification_id,parent_user_id,primary_activity_code,allowed_activity_codes").single();
 if(childError||!child)return out(500,{message:childError?.message||"تعذر إنشاء سجل المستخدم الفرعي."},origin);
 const {data:created,error:createError}=await admin.auth.admin.createUser({email:login,password,email_confirm:true,user_metadata:{full_name:nameAr,login_username:login,erp_company_id:company,parent_erp_user_id:parentId}});
 if(createError||!created.user){await admin.from("erp_users").update({is_active:false,login_username:null,updated_at:new Date().toISOString()}).eq("id",child.id).eq("company_id",company);return out(502,{message:createError?.message||"تعذر إنشاء حساب الدخول."},origin);}
 const authId=created.user.id;
 const failClosed=async()=>{await admin.from("erp_company_members").update({is_active:false}).eq("company_id",company).eq("user_id",authId);await admin.from("erp_users").update({is_active:false,updated_at:new Date().toISOString()}).eq("id",child.id).eq("company_id",company);};
 const {error:linkError}=await admin.from("erp_users").update({auth_user_id:authId,updated_at:new Date().toISOString()}).eq("id",child.id).eq("company_id",company).is("auth_user_id",null);
 if(linkError){await failClosed();return out(500,{message:"تعذر ربط حساب الدخول؛ تم تعطيل السجل غير المكتمل."},origin);}
 const {error:memberError}=await admin.from("erp_company_members").upsert({company_id:company,user_id:authId,member_role:"viewer",is_active:true},{onConflict:"company_id,user_id"});
 if(memberError){await failClosed();return out(500,{message:"تعذر إنشاء عضوية المستخدم؛ تم تعطيل السجل غير المكتمل."},origin);}
 const {error:restoreError}=await admin.from("erp_users").update({name_ar:nameAr,name_en:null,user_type_id:child.user_type_id,classification_id:child.classification_id,parent_user_id:parentId,primary_activity_code:child.primary_activity_code,allowed_activity_codes:child.allowed_activity_codes,login_username:login,updated_at:new Date().toISOString()}).eq("id",child.id).eq("company_id",company);
 if(restoreError){await failClosed();return out(500,{message:"تعذر استكمال بيانات المستخدم؛ تم تعطيل السجل غير المكتمل."},origin);}
 const {error:profileError}=await admin.from("erp_company_member_profiles").upsert({company_id:company,user_id:authId,display_name:nameAr,updated_at:new Date().toISOString()},{onConflict:"company_id,user_id"});
 if(profileError){await failClosed();return out(500,{message:"تعذر حفظ ملف المستخدم؛ تم تعطيل الحساب غير المكتمل."},origin);}
 if(inherited.length){const rows=inherited.map(r=>({company_id:company,user_id:child.id,...r,updated_at:new Date().toISOString()}));const {error:permissionError}=await admin.from("erp_user_permission_matrix").upsert(rows,{onConflict:"user_id,menu_name,submenu_name,page_name"});if(permissionError){await failClosed();return out(500,{message:"تعذر تطبيق الصلاحيات؛ تم تعطيل الحساب غير المكتمل."},origin);}}
 return out(200,{success:true,child_user_id:child.id,auth_user_id:authId,message:"تم إنشاء المستخدم الفرعي وحساب الدخول وتطبيق الصلاحيات المحددة."},origin);
});
