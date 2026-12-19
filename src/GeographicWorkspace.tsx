import {useState} from "react";
import CountryMasterWorkspace from "./CountryMasterWorkspace";
import LiveMasterDataWorkspace from "./LiveMasterDataWorkspace";

type TabId="countries"|"governorates"|"districts"|"areas"|"tree";
const tabs:{id:TabId;label:string;level?:string}[]=[
 {id:"countries",label:"الدول"},
 {id:"governorates",label:"محافظات",level:"governorate"},
 {id:"districts",label:"مراكز وأحياء",level:"district"},
 {id:"areas",label:"مناطق وقرى",level:"area"},
 {id:"tree",label:"تقسيم جغرافي",level:"الكل"},
];
export default function GeographicWorkspace(){
 const [active,setActive]=useState<TabId>("countries");
 const selected=tabs.find(tab=>tab.id===active)!;
 return <section dir="rtl" style={{display:"grid",gap:12}}>
  <nav aria-label="أقسام البيانات الجغرافية" role="tablist" style={{display:"flex",gap:8,flexWrap:"wrap",padding:"10px",background:"#fff",border:"1px solid #e8e1ee",borderRadius:12}}>
   {tabs.map(tab=><button key={tab.id} type="button" role="tab" aria-selected={active===tab.id} onClick={()=>setActive(tab.id)} style={{border:active===tab.id?"1px solid #3E007D":"1px solid #e5ddeb",background:active===tab.id?"#3E007D":"#fff",color:active===tab.id?"#fff":"#3E007D",borderRadius:9,padding:"9px 16px",fontWeight:800,cursor:"pointer"}}>{tab.label}</button>)}
  </nav>
  {active==="countries"?<CountryMasterWorkspace/>:<LiveMasterDataWorkspace key={active} kind="geo" initialLevel={selected.level||"الكل"}/>}
 </section>;
}
