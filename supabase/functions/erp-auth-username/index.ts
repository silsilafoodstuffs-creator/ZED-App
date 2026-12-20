import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const allowedOrigins=new Set(["https://silsilafoodstuffs-creator.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
const headers=(origin:string|null)=>({"Access-Control-Allow-Origin":origin&&allowedOrigins.has(origin)?origin:"null","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
const reply=(status:number,body:unknown,origin:string|null)=>new Response(JSON.stringify(body),{status,headers:headers(origin)});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");if(req.method==="OPTIONS")return new Response("ok",{headers:headers(origin)});
 if(req.method!=="POST")return reply(405,{message:"طريقة الطلب غير مدعومة."},origin);
 if(!origin||!allowedOrigins.has(origin))return reply(403,{message:"مصدر الطلب غير مسموح."},origin);
 let body:Record<string,unknown>;try{const raw=await req.text();if(raw.length>8000)return reply(413,{message:"حجم الطلب أكبر من المسموح."},origin);body=JSON.parse(raw);}catch{return reply(400,{message:"بيانات الطلب غير صحيحة."},origin);}
 const action=String(body.action||"login"),identifier=String(body.identifier||"").trim().toLowerCase(),password=String(body.password||"");
 if(!identifier||identifier.length>254||!["login","reset"].includes(action))return reply(400,{message:"أدخل اسم الدخول أو البريد الإلكتروني."},origin);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const publicClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:matches,error:lookupError}=await admin.from("erp_users").select("id,auth_user_id,company_id,is_active").ilike("login_username",identifier).limit(2);
 let resolvedEmail=identifier;
 const hasAlias=!!matches&&matches.length>0;
 let validAlias=false;
 if(!lookupError&&matches?.length===1&&matches[0].auth_user_id&&matches[0].is_active){
   const row=matches[0];
   const {data:membership,error:membershipError}=await admin.from("erp_company_members").select("is_active").eq("company_id",row.company_id).eq("user_id",row.auth_user_id).eq("is_active",true).maybeSingle();
   if(!membershipError&&membership){
     const {data:userData,error:userError}=await admin.auth.admin.getUserById(row.auth_user_id);
     if(!userError&&userData.user?.email){resolvedEmail=userData.user.email.toLowerCase();validAlias=true;}
   }
 }
 if(action==="reset"){
   const redirectTo=String(body.redirect_to||"");let redirect:URL;
   try{redirect=new URL(redirectTo);}catch{return reply(400,{message:"رابط الاستعادة غير صالح."},origin);}
   if(redirect.origin!==origin||!(redirect.pathname.startsWith("/ZED-App/")||origin.includes("localhost")||origin.includes("127.0.0.1")))return reply(400,{message:"رابط الاستعادة غير مسموح."},origin);
   if(hasAlias&&!validAlias)return reply(200,{success:true,message:"إذا كان الحساب مسجلًا، فسيصلك رابط استعادة كلمة المرور على البريد المرتبط به."},origin);
   await publicClient.auth.resetPasswordForEmail(validAlias?resolvedEmail:identifier,{redirectTo});
   return reply(200,{success:true,message:"إذا كان الحساب مسجلًا، فسيصلك رابط استعادة كلمة المرور على البريد المرتبط به."},origin);
 }
 if(!password||password.length>128||lookupError||(hasAlias&&!validAlias)||(!validAlias&&hasAlias))return reply(401,{message:"اسم الدخول أو كلمة المرور غير صحيحة."},origin);
 if(!validAlias)return reply(401,{message:"اسم الدخول أو كلمة المرور غير صحيحة."},origin);
 const {data:sessionData,error:signInError}=await publicClient.auth.signInWithPassword({email:resolvedEmail,password});
 if(signInError||!sessionData.session)return reply(401,{message:"اسم الدخول أو كلمة المرور غير صحيحة."},origin);
 return reply(200,{success:true,session:{access_token:sessionData.session.access_token,refresh_token:sessionData.session.refresh_token}},origin);
});
