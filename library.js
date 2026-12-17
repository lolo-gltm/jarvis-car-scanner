// JARVIS Car Scanner · Catálogo, VIN, inspección, comparación y garaje
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const cfg = window.JCS_CONFIG || {};
  const state = { sb:null, session:null, brands:[], models:[], versions:[], scans:[], garage:[] };
  const CHECKS = [
    ["EXTERIOR","Carrocería y pintura"],["EXTERIOR","Parabrisas y cristales"],["EXTERIOR","Faros y luces"],["EXTERIOR","Neumáticos y desgaste"],["EXTERIOR","Llantas y tuercas"],
    ["INTERIOR","Cinturones de seguridad"],["INTERIOR","Tablero y testigos"],["INTERIOR","Aire acondicionado"],["INTERIOR","Alzavidrios y cierres"],
    ["MOTOR","Nivel y estado de aceite"],["MOTOR","Refrigerante y posibles pérdidas"],["MOTOR","Correas y mangueras"],["MOTOR","Batería y bornes"],["MOTOR","Ruidos o vibraciones"],
    ["FRENOS Y TREN","Freno de servicio"],["FRENOS Y TREN","Freno de estacionamiento"],["FRENOS Y TREN","Dirección y suspensión"],["FRENOS Y TREN","Fugas debajo del vehículo"],
    ["PRUEBA","Arranque en frío"],["PRUEBA","Caja y cambios"],["PRUEBA","Temperatura de funcionamiento"],["PRUEBA","Ruidos durante la marcha"]
  ];
  const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const val = id => $(id)?.value?.trim() || "";
  const say = (id, message, kind="") => { const n=$(id); if(!n) return; n.textContent=message||""; n.className="status "+kind; };
  const addOption = (select,value,label,disabled=false) => { const o=document.createElement("option");o.value=value;o.textContent=label;o.disabled=disabled;select.append(o); };
  const card = (title,meta="") => { const n=document.createElement("article");n.className="item-card";const h=document.createElement("h3");h.textContent=title;n.append(h);if(meta){const p=document.createElement("p");p.className="meta";p.textContent=meta;n.append(p);}return n; };
  const line = (box,label,value) => { if(value===null||value===undefined||String(value)==="")return;const row=document.createElement("div");row.className="data-line";const a=document.createElement("span"),b=document.createElement("strong");a.textContent=label;b.textContent=String(value);row.append(a,b);box.append(row); };
  const fail = (message) => { $("globalNotice").textContent=message; $("globalNotice").classList.add("bad"); };
  const cleanVin = value => String(value||"").toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g,"");
  function activeTab(name) {
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
    document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id==="tab-"+name));
    const u=new URL(location.href);u.searchParams.set("tab",name);history.replaceState({}, "", u);
  }
  async function requireSession() {
    if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase) throw new Error("No está configurada la conexión con Supabase.");
    state.sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
    const {data,error}=await state.sb.auth.getSession();if(error)throw error;
    state.session=data.session;
    $("accountStatus").textContent=state.session?.user?.email||"CATÁLOGO PÚBLICO";
    $("globalNotice").textContent=state.session?"Sesión activa. Tu garaje, escaneos e inspecciones son privados.":"Podés consultar el catálogo público. Para VIN, garaje e inspecciones, iniciá sesión desde Configuración del escáner.";
    document.querySelectorAll("#tab-vin input,#tab-vin button,#tab-inspect input,#tab-inspect select,#tab-inspect button,#tab-garage input,#tab-garage select,#tab-garage button").forEach(n=>{if(!state.session)n.disabled=true;});
    return state.sb;
  }
  async function loadCatalog() {
    const [br,mo]=await Promise.all([
      state.sb.from("brands").select("id,name,country,data_status").order("name").limit(500),
      state.sb.from("models").select("id,brand_id,name,segment,vehicle_type,data_status").order("name").limit(1500)
    ]);
    if(br.error)throw br.error;if(mo.error)throw mo.error;
    state.brands=br.data||[];state.models=mo.data||[];
    fillBrands("catBrand");fillBrands("garageBrand");
    $("catalogMeta").textContent=state.brands.length+" marcas · "+state.models.length+" familias de modelos en el índice inicial.";
    $("catalogResults").replaceChildren();
    const p=document.createElement("p");p.className="empty";p.textContent="Elegí una marca y un modelo para explorar generaciones y versiones disponibles."; $("catalogResults").append(p);
    fillCompareVersions();
  }
  function fillBrands(id) {
    const s=$(id);s.replaceChildren();addOption(s,"",id==="catBrand"?"Todas las marcas":"Elegir marca");
    state.brands.forEach(b=>addOption(s,String(b.id),b.name+(b.country?" · "+b.country:"")));
  }
  function fillModelsFor(selectId,brandId,placeholder) {
    const s=$(selectId);s.replaceChildren();addOption(s,"",placeholder);
    state.models.filter(m=>String(m.brand_id)===String(brandId)).forEach(m=>addOption(s,String(m.id),(m.vehicle_type==="motorcycle"?"🏍 Motocicleta · ":"🚗 Auto · ")+m.name+(m.segment?" · "+m.segment:"")));
    s.disabled=!brandId||!s.options.length||s.options.length===1;
  }
  async function loadGenerations(modelId) {
    const s=$("catGeneration"),v=$("catVersion");s.replaceChildren();v.replaceChildren();addOption(s,"","Elegí generación");addOption(v,"","Elegí versión");
    s.disabled=true;v.disabled=true;$("catalogResults").replaceChildren();
    if(!modelId){const p=document.createElement("p");p.className="empty";p.textContent="Elegí un modelo."; $("catalogResults").append(p);return;}
    const {data,error}=await state.sb.from("generations").select("id,model_id,code,name,start_year,end_year,body_styles,data_status,source_name,source_url").eq("model_id",modelId).order("start_year",{ascending:true});
    if(error)throw error;
    (data||[]).forEach(g=>addOption(s,String(g.id),[g.code,g.name,g.start_year?(g.start_year+"–"+(g.end_year||"actualidad")):""].filter(Boolean).join(" · ")||"Generación"));
    s.disabled=!(data||[]).length;
    const p=document.createElement("p");p.className="empty";p.textContent=(data||[]).length?"Elegí una generación para ver sus versiones.":"El modelo está en el índice de búsqueda, pero todavía no tiene generaciones verificadas cargadas. No se inventan rangos de producción."; $("catalogResults").append(p);
  }
  async function loadVersions(generationId) {
    const s=$("catVersion");s.replaceChildren();addOption(s,"","Elegí versión");s.disabled=true;$("catalogResults").replaceChildren();
    if(!generationId)return;
    const {data,error}=await state.sb.from("versions").select("id,name,market,years,body_style,data_status").eq("generation_id",generationId).order("name");
    if(error)throw error;
    (data||[]).forEach(v=>addOption(s,String(v.id),[v.name,v.market,v.years].filter(Boolean).join(" · ")));
    s.disabled=!(data||[]).length;
    const p=document.createElement("p");p.className="empty";p.textContent=(data||[]).length?"Elegí una versión para abrir la ficha técnica.":"Esta generación aún no tiene versiones verificadas en la base."; $("catalogResults").append(p);
  }
  async function loadVersionDetail(versionId) {
    $("catalogResults").replaceChildren();
    const {data,error}=await state.sb.from("versions").select("id,name,market,years,body_style,data_status,source_name,source_url,generations(name,code,start_year,end_year,models(name,brands(name))),spec_values(id,field,value,unit,market,source_name,source_url,verified_at),version_engines(is_primary,notes,engines(id,name,code,configuration,fuel,aspiration,displacement_cc,cylinders,power_hp,power_kw,torque_nm,hybrid_type,market,source_name,source_url,verified_at))").eq("id",versionId).maybeSingle();
    if(error)throw error;if(!data)return;
    const box=card(data.name,[data.generations?.models?.brands?.name,data.generations?.models?.name,data.generations?.name,data.years,data.market].filter(Boolean).join(" · "));
    const badge=document.createElement("span");badge.className="pill "+(data.data_status==="verified"?"":"warn");badge.textContent=data.data_status==="verified"?"FICHA VERIFICADA":"DATOS PARCIALES";box.append(badge);
    if(data.body_style)line(box,"Carrocería",data.body_style);
    if(data.source_name){const p=document.createElement("p");p.className="meta";p.textContent="Fuente oficial de la versión: "+data.source_name;box.append(p);}
    if(data.source_url&&/^https?:\/\//i.test(data.source_url)){const a=document.createElement("a");a.href=data.source_url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="ABRIR FUENTE OFICIAL DE LA VERSIÓN";a.className="pill";box.append(a);}
    const engines=(data.version_engines||[]).map(x=>x.engines).filter(Boolean);
    engines.forEach(e=>{
      const h=document.createElement("h3");h.textContent=(xName(e.name,e.code))+(engines.length>1?" · MOTOR":"");h.style.marginTop="16px";box.append(h);
      [["Configuración",e.configuration],["Combustible",e.fuel],["Sobrealimentación",e.aspiration],["Cilindrada",e.displacement_cc?e.displacement_cc+" cc":""],["Cilindros",e.cylinders],["Potencia",e.power_hp?e.power_hp+" hp":(e.power_kw?e.power_kw+" kW":"")],["Torque",e.torque_nm?e.torque_nm+" Nm":""],["Híbrido",e.hybrid_type],["Mercado",e.market]].forEach(([k,v])=>line(box,k,v));
      const source=document.createElement("p");source.className="meta";source.textContent="Fuente del motor: "+(e.source_name||"no informada")+(e.verified_at?" · verificado "+new Date(e.verified_at).toLocaleDateString("es-AR"):"");box.append(source);
      if(e.source_url){const a=document.createElement("a");a.href=e.source_url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="ABRIR FUENTE";a.className="pill";box.append(a);}
    });
    const specs=data.spec_values||[];
    if(specs.length){const h=document.createElement("h3");h.textContent="ESPECIFICACIONES";h.style.marginTop="16px";box.append(h);
      specs.forEach(sp=>line(box,sp.field,sp.value+(sp.unit?" "+sp.unit:"")+(sp.market?" · "+sp.market:"")));
      const sources=[...new Set(specs.map(s=>s.source_name).filter(Boolean))];const p=document.createElement("p");p.className="meta";p.textContent="Fuentes: "+(sources.join(" · ")||"no informadas");box.append(p);
      specs.filter(s=>s.source_url).forEach(sp=>{const a=document.createElement("a");a.href=sp.source_url;a.target="_blank";a.rel="noopener noreferrer";a.className="pill";a.textContent="FUENTE: "+(sp.source_name||sp.field);box.append(a);});
    }else{const p=document.createElement("p");p.className="meta";p.textContent="Aún no hay especificaciones técnicas asociadas a esta versión.";box.append(p);}
    $("catalogResults").append(box);
  }
  function xName(name,code){return [name,code].filter(Boolean).join(" · ")||"Motor";}
  function groupModels() {
    const brandId=$("catBrand").value;const q=norm(val("catalogSearch"));
    const filtered=state.models.filter(m=>(!brandId||String(m.brand_id)===brandId)&&(!q||norm(m.name+" "+m.segment).includes(q)));
    $("catalogResults").replaceChildren();
    if(!filtered.length){const p=document.createElement("p");p.className="empty";p.textContent="No hay coincidencias en el índice."; $("catalogResults").append(p);return;}
    const p=document.createElement("p");p.className="meta";p.textContent=filtered.length+" familias de modelos. Seleccioná un modelo para consultar generaciones."; $("catalogResults").append(p);
    filtered.slice(0,100).forEach(m=>{
      const b=state.brands.find(x=>x.id===m.brand_id);const vehicleLabel=m.vehicle_type==="motorcycle"?"Motocicleta BMW Motorrad":"Automóvil";const c=card((m.vehicle_type==="motorcycle"?"🏍 ":"🚗 ")+(b?.name||"Marca")+" · "+m.name,[vehicleLabel,m.segment].filter(Boolean).join(" · "));
      const tag=document.createElement("span");tag.className="pill warn";tag.textContent="ÍNDICE · SIN FICHA TÉCNICA COMPLETA";c.append(tag);
      const btn=document.createElement("button");btn.type="button";btn.textContent=m.vehicle_type==="motorcycle"?"EXPLORAR MOTOCICLETA":"EXPLORAR MODELO";btn.addEventListener("click",()=>{$("catBrand").value=String(m.brand_id);fillModelsFor("catModel",m.brand_id,"Elegir modelo");$("catModel").value=String(m.id);loadGenerations(m.id).catch(e=>say("catalogMeta",e.message,"error"));});c.append(btn);$("catalogResults").append(c);
    });
  }
  async function fillCompareVersions() {
    const a=$("compareA"),b=$("compareB");a.replaceChildren();b.replaceChildren();addOption(a,"","Seleccioná una versión");addOption(b,"","Seleccioná una versión");
    const {data,error}=await state.sb.from("versions").select("id,name,market,years,generations(name,models(name,brands(name)))").order("name").limit(1000);
    if(error)throw error;state.versions=data||[];
    state.versions.forEach(v=>{const label=[v.generations?.models?.brands?.name,v.generations?.models?.name,v.generations?.name,v.name,v.market,v.years].filter(Boolean).join(" · ");addOption(a,String(v.id),label);addOption(b,String(v.id),label);});
    if(!state.versions.length){say("compareStatus","El comparador ya está conectado, pero todavía no hay versiones técnicas cargadas. Primero se tienen que verificar generaciones, versiones y motores.","");}
  }
  async function compareVersions() {
    const ids=[val("compareA"),val("compareB")];if(!ids[0]||!ids[1]){say("compareStatus","Seleccioná dos versiones.","error");return;}if(ids[0]===ids[1]){say("compareStatus","Elegí dos versiones diferentes.","error");return;}
    say("compareStatus","Consultando especificaciones del catálogo…");
    const query=()=>state.sb.from("versions").select("id,name,market,years,body_style,spec_values(field,value,unit,source_name,source_url),version_engines(engines(name,code,configuration,fuel,displacement_cc,cylinders,power_hp,power_kw,torque_nm,hybrid_type,source_name,source_url))").in("id",ids);
    const {data,error}=await query();if(error)throw error;
    const a=data.find(x=>String(x.id)===ids[0]),b=data.find(x=>String(x.id)===ids[1]);if(!a||!b)throw new Error("No se encontraron ambas versiones.");
    const mapSpecs=version=>{const out=new Map();(version.spec_values||[]).forEach(s=>out.set(s.field,{value:s.value,unit:s.unit,source:s.source_name,url:s.source_url}));return out;};
    const sa=mapSpecs(a),sb=mapSpecs(b),keys=[...new Set([...sa.keys(),...sb.keys()])].sort();
    const wrap=card([a.name,b.name].join(" VS "),[a.market,b.market].join(" · "));
    const table=document.createElement("table");table.className="compare-table";const head=document.createElement("tr");["DATO","VERSIÓN A","VERSIÓN B"].forEach(t=>{const th=document.createElement("th");th.textContent=t;head.append(th);});table.append(head);
    keys.forEach(k=>{const row=document.createElement("tr");const values=[k,sa.get(k)?sa.get(k).value+(sa.get(k).unit?" "+sa.get(k).unit:""):"Sin dato",sb.get(k)?sb.get(k).value+(sb.get(k).unit?" "+sb.get(k).unit:""):"Sin dato"];values.forEach((v,i)=>{const td=document.createElement("td");td.textContent=v;if(i>0&&sa.get(k)?.value!==sb.get(k)?.value)td.className="diff";row.append(td);});table.append(row);});
    wrap.append(table);
    const engines=version=>(version.version_engines||[]).map(x=>x.engines).filter(Boolean).map(e=>[e.name||e.code,e.configuration,e.fuel,e.displacement_cc?e.displacement_cc+" cc":"",e.power_hp?e.power_hp+" hp":"",e.torque_nm?e.torque_nm+" Nm":""].filter(Boolean).join(" · "));
    [["MOTORES VERSIÓN A",engines(a)],["MOTORES VERSIÓN B",engines(b)]].forEach(([h,items])=>{const t=document.createElement("h3");t.textContent=h;t.style.marginTop="16px";wrap.append(t);const p=document.createElement("p");p.textContent=items.length?items.join(" | "):"Sin motores validados asociados.";wrap.append(p);});
    if(!keys.length){const p=document.createElement("p");p.textContent="No hay especificaciones técnicas comparables para estas versiones.";wrap.append(p);}
    $("compareResult").replaceChildren(wrap);say("compareStatus","Comparación generada con los datos actualmente documentados.","ok");
  }
  function renderCheckList() {
    const root=$("checklist");root.replaceChildren();const groups=new Map();
    CHECKS.forEach((item,index)=>{if(!groups.has(item[0]))groups.set(item[0],[]);groups.get(item[0]).push({label:item[1],index});});
    groups.forEach((items,name)=>{const g=document.createElement("div");g.className="check-group";const h=document.createElement("h4");h.textContent=name;g.append(h);
      items.forEach(({label,index})=>{const row=document.createElement("label");row.className="check-row";const text=document.createElement("span");text.textContent=label;const sel=document.createElement("select");sel.dataset.index=String(index);
        [["pending","Sin revisar"],["good","Correcto"],["attention","Observar"],["fault","Falla"]].forEach(([v,t])=>addOption(sel,v,t));row.append(text,sel);g.append(row);});root.append(g);});
  }
  async function loadGarage() {
    const {data,error}=await state.sb.from("garage_vehicles").select("id,nickname,vin,model_year,odometer_km,notes,created_at,scan_id,primary_photo_path,brands(name),models(name),generations(name),versions(name)").order("created_at",{ascending:false}).limit(100);
    if(error)throw error;
    state.garage=await Promise.all((data||[]).map(async vehicle=>{
      if(!vehicle.primary_photo_path)return vehicle;
      const {data:signed,error:signError}=await state.sb.storage.from("scan-photos").createSignedUrl(vehicle.primary_photo_path,3600);
      return {...vehicle,photo_url:!signError?signed?.signedUrl||null:null};
    }));
    const ins=$("inspectionVehicle");const prev=ins.value;ins.replaceChildren();addOption(ins,"","Seleccioná tu vehículo");state.garage.forEach(v=>addOption(ins,v.id,[v.nickname,[v.brands?.name,v.models?.name,v.model_year].filter(Boolean).join(" ")].filter(Boolean).join(" · ")));if(state.garage.some(v=>v.id===prev))ins.value=prev;
    renderGarageList();
  }
  function renderGarageList() {
    const root=$("garageList");root.replaceChildren();
    if(!state.garage.length){const p=document.createElement("p");p.className="empty";p.textContent="Tu garaje está vacío. Agregá un vehículo o vinculá uno de tus escaneos.";root.append(p);return;}
    state.garage.forEach(v=>{const c=card(v.nickname,[v.brands?.name,v.models?.name,v.generations?.name,v.versions?.name,v.model_year].filter(Boolean).join(" · ")||"Vehículo agregado");if(v.photo_url){const image=document.createElement("img");image.className="garage-photo";image.src=v.photo_url;image.alt="Foto guardada de "+v.nickname;image.loading="lazy";c.prepend(image);}if(v.vin)line(c,"VIN",v.vin);if(v.odometer_km!==null)line(c,"Kilometraje",v.odometer_km+" km");if(v.notes){const p=document.createElement("p");p.textContent=v.notes;c.append(p);}
      const actions=document.createElement("div");actions.className="actions";const ins=document.createElement("button");ins.textContent="INSPECCIONAR";ins.type="button";ins.addEventListener("click",()=>{activeTab("inspect");$("inspectionVehicle").value=v.id;});
      const del=document.createElement("button");del.textContent="ELIMINAR";del.type="button";del.className="danger";del.addEventListener("click",()=>deleteGarage(v.id));actions.append(ins,del);c.append(actions);root.append(c);});
  }
  async function deleteGarage(id) {
    if(!confirm("¿Eliminar este vehículo de tu garaje? Las inspecciones anteriores se conservan sin el vínculo al vehículo."))return;
    const {error}=await state.sb.from("garage_vehicles").delete().eq("id",id);if(error){say("garageStatus",error.message,"error");return;}say("garageStatus","Vehículo eliminado del garaje.","ok");await loadGarage();
  }
  async function loadScans() {
    const {data,error}=await state.sb.from("scans").select("id,kind,created_at,title,vin,result,photo_paths").order("created_at",{ascending:false}).limit(100);
    if(error)throw error;state.scans=data||[];
    const s=$("garageScan");s.replaceChildren();addOption(s,"","Sin escaneo asociado");state.scans.forEach(scan=>addOption(s,scan.id,[scan.kind==="vin"?"VIN":"FOTOS",scan.title||scan.vin||"Escaneo",new Date(scan.created_at).toLocaleDateString("es-AR")].join(" · ")));
  }
  function findBrandName(name) {const n=norm(name);return state.brands.find(b=>norm(b.name)===n||(Array.isArray(b.aliases)&&b.aliases.some(x=>norm(x)===n))); }
  function fillGarageModel(brandId,modelName) {
    fillModelsFor("garageModel",brandId,"Elegí modelo");
    if(modelName){const model=state.models.find(m=>m.brand_id===Number(brandId)&&norm(m.name)===norm(modelName));if(model)$("garageModel").value=String(model.id);}
  }
  async function useScan() {
    const scan=state.scans.find(x=>x.id===val("garageScan"));if(!scan)return;
    let make="",model="",year=null,vin=scan.vin||"",generation="";
    const result=scan.result||{};
    if(scan.kind==="vin"){const d=result.decoded||{};make=d.make||"";model=d.model||"";year=Number(d.model_year)||null;}
    else{const identification=result.identification||result;const best=identification.candidates?.[0]||{};make=best.make||"";model=best.model||"";year=Number(best.year_estimate)||null;generation=best.generation||"";}
    const brand=findBrandName(make);if(brand){$("garageBrand").value=String(brand.id);fillGarageModel(brand.id,model);}
    $("garageNickname").value=[make,model].filter(Boolean).join(" ")||scan.title||"Mi vehículo";
    if(year&&year>1885&&year<2028)$("garageYear").value=year;
    if(vin)$("garageVin").value=vin;
    const note=generation?"Generación estimada por escaneo: "+generation+". Confirmar mediante VIN/documentación.":"";
    if(note)$("garageNotes").value=note;
    say("garageStatus","Datos básicos importados del escaneo. Revisalos antes de guardar.","ok");
  }
  async function addGarage() {
    if(!state.session){say("garageStatus","Iniciá sesión desde Configuración.","error");return;}
    const nickname=val("garageNickname");if(!nickname){say("garageStatus","Escribí un nombre para el vehículo.","error");return;}
    const brandId=val("garageBrand")||null,modelId=val("garageModel")||null,scanId=val("garageScan")||null;
    const vin=cleanVin(val("garageVin"));if(vin&&vin.length!==17){say("garageStatus","El VIN debe tener 17 caracteres válidos.","error");return;}
    const payload={nickname,brand_id:brandId?Number(brandId):null,model_id:modelId?Number(modelId):null,scan_id:scanId,vin:vin||null,model_year:Number(val("garageYear"))||null,odometer_km:val("garageOdometer")?Number(val("garageOdometer")):null,notes:val("garageNotes")||null};
    const scan=state.scans.find(x=>x.id===scanId);if(scan?.photo_paths?.length)payload.primary_photo_path=scan.photo_paths[0];
    const {error}=await state.sb.from("garage_vehicles").insert(payload);if(error){say("garageStatus","No se pudo guardar: "+error.message,"error");return;}
    ["garageNickname","garageYear","garageVin","garageOdometer","garageNotes"].forEach(id=>$(id).value="");$("garageScan").value="";
    say("garageStatus","Vehículo guardado en tu garaje privado.","ok");await loadGarage();
  }
  async function saveInspection() {
    if(!state.session){say("inspectionStatus","Iniciá sesión desde Configuración.","error");return;}
    const garageId=val("inspectionVehicle");if(!garageId){say("inspectionStatus","Elegí un vehículo de tu garaje antes de guardar.","error");return;}
    const checklist=[...$("checklist").querySelectorAll("select")].map(s=>({label:CHECKS[Number(s.dataset.index)][1],category:CHECKS[Number(s.dataset.index)][0],status:s.value}));
    const statuses=checklist.map(x=>x.status);const computed=statuses.includes("fault")?"fault":statuses.includes("attention")?"attention":statuses.every(x=>x==="good")?"good":"pending";
    const explicit=val("inspectionOverall");const overall=explicit==="pending"?computed:explicit;
    const odometer=val("inspectionOdometer");
    const payload={garage_vehicle_id:garageId,overall_condition:overall,odometer_km:odometer?Number(odometer):null,checklist,notes:val("inspectionNotes")||null};
    const {error}=await state.sb.from("vehicle_inspections").insert(payload);if(error){say("inspectionStatus","No se pudo guardar: "+error.message,"error");return;}
    say("inspectionStatus","Inspección guardada de forma privada.","ok");$("inspectionNotes").value="";await loadInspectionHistory();
  }
  async function loadInspectionHistory() {
    const root=$("inspectionHistory");root.replaceChildren();
    const {data,error}=await state.sb.from("vehicle_inspections").select("id,overall_condition,odometer_km,notes,created_at,checklist,garage_vehicles(nickname)").order("created_at",{ascending:false}).limit(20);
    if(error)throw error;
    if(!data?.length){const p=document.createElement("p");p.className="empty";p.textContent="Todavía no hay inspecciones guardadas.";root.append(p);return;}
    data.forEach(i=>{const c=card(i.garage_vehicles?.nickname||"Inspección",new Date(i.created_at).toLocaleString("es-AR")+" · "+i.overall_condition.toUpperCase()+(i.odometer_km!==null?" · "+i.odometer_km+" km":""));if(i.notes){const p=document.createElement("p");p.textContent=i.notes;c.append(p);}const count=(i.checklist||[]).filter(x=>x.status==="fault"||x.status==="attention").length;const p=document.createElement("p");p.className="meta";p.textContent=count+" punto(s) que requieren atención.";c.append(p);root.append(c);});
  }
  function renderVin(data) {
    const root=$("vinResult");root.replaceChildren();const decoded=data.decoded||{};
    const c=card([decoded.make,decoded.model].filter(Boolean).join(" ")||"VIN sin identificación completa",[decoded.model_year,decoded.series,decoded.trim].filter(Boolean).join(" · "));
    const badge=document.createElement("span");badge.className="pill "+(data.status==="decoded"?"":"warn");badge.textContent=data.status==="decoded"?"DECODIFICACIÓN":"RESULTADO PARCIAL";c.append(badge);
    [["Fabricante",decoded.manufacturer],["Marca",decoded.make],["Modelo",decoded.model],["Año modelo",decoded.model_year],["Serie",decoded.series],["Versión / trim",decoded.trim],["Tipo de vehículo",decoded.vehicle_type],["Carrocería",decoded.body_class],["Motor",decoded.engine],["Cilindrada",decoded.displacement],["Cilindros",decoded.cylinders],["Combustible",decoded.fuel],["Tracción",decoded.drive_type],["Transmisión",decoded.transmission],["Planta",decoded.plant],["País de fabricación",decoded.plant_country]].forEach(([k,v])=>line(c,k,v));
    const p=document.createElement("p");p.className="meta";p.textContent=data.note||"La salida depende de la información declarada por el fabricante y de la cobertura del VIN en NHTSA.";c.append(p);
    if(data.source_url){const a=document.createElement("a");a.href=data.source_url;a.target="_blank";a.rel="noopener noreferrer";a.className="pill";a.textContent="FUENTE NHTSA";c.append(a);}
    root.append(c);
  }
  async function loadSelectedVin() {
    const selectedId=new URLSearchParams(location.search).get("scan");
    if(!selectedId||!state.session)return;
    const {data,error}=await state.sb.from("scans").select("id,vin,result,kind").eq("id",selectedId).eq("kind","vin").maybeSingle();
    if(error)throw error;
    if(!data)throw new Error("No encontré esta consulta VIN en tu historial privado.");
    renderVin(data.result||{});
    say("vinStatus","Consulta VIN recuperada desde el historial privado.","ok");
  }
  async function decodeVin() {
    if(!state.session){say("vinStatus","Iniciá sesión desde Configuración para usar el lector privado.","error");return;}
    const vin=cleanVin(val("vinInput"));if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)){say("vinStatus","El VIN debe contener 17 caracteres y no puede incluir I, O ni Q.","error");return;}
    const year=val("vinYear")?Number(val("vinYear")):null;if(year!==null&&(!Number.isInteger(year)||year<1981||year>2026)){say("vinStatus","El año debe estar entre 1981 y 2026.","error");return;}
    $("decodeVin").disabled=true;say("vinStatus","Consultando NHTSA vPIC…");
    try{const {data,error}=await state.sb.functions.invoke("decode-vin",{body:{vin,model_year:year}});if(error){let msg=error.message;try{const j=await error.context.json();msg=j.error||msg;}catch(_){}throw new Error(msg);}if(data?.error)throw new Error(data.error);renderVin(data);say("vinStatus",data.saved?"VIN decodificado y guardado en tu historial privado.":"Resultado recibido; no se pudo guardar en el historial.","ok");await loadVinHistory();await loadScans();}
    catch(e){say("vinStatus","No se pudo decodificar: "+(e.message||"error desconocido"),"error");}
    finally{$("decodeVin").disabled=false;}
  }
  async function loadVinHistory() {
    const root=$("vinHistory");root.replaceChildren();
    const {data,error}=await state.sb.from("scans").select("id,created_at,title,vin,result").eq("kind","vin").order("created_at",{ascending:false}).limit(10);
    if(error)throw error;if(!data?.length){const p=document.createElement("p");p.className="empty";p.textContent="Todavía no hay consultas VIN guardadas.";root.append(p);return;}
    data.forEach(s=>{const d=s.result?.decoded||{};const c=card([d.make,d.model].filter(Boolean).join(" ")||s.title||"Consulta VIN",new Date(s.created_at).toLocaleString("es-AR")+" · "+(s.vin||"VIN"));const btn=document.createElement("button");btn.type="button";btn.textContent="VER RESULTADO";btn.addEventListener("click",()=>{renderVin(s.result||{});say("vinStatus","Mostrando la consulta guardada en tu historial.","ok");});c.append(btn);root.append(c);});
  }
  function bindEvents() {
    document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>activeTab(b.dataset.tab)));
    $("catBrand").addEventListener("change",()=>{fillModelsFor("catModel",$("catBrand").value,"Elegí modelo");groupModels();$("catGeneration").disabled=true;$("catVersion").disabled=true;});
    $("catModel").addEventListener("change",()=>loadGenerations(val("catModel")).catch(e=>say("catalogMeta",e.message,"error")));
    $("catGeneration").addEventListener("change",()=>loadVersions(val("catGeneration")).catch(e=>say("catalogMeta",e.message,"error")));
    $("catVersion").addEventListener("change",()=>loadVersionDetail(val("catVersion")).catch(e=>say("catalogMeta",e.message,"error")));
    $("garageBrand").addEventListener("change",()=>fillGarageModel(val("garageBrand")));
    $("garageScan").addEventListener("change",()=>useScan().catch(e=>say("garageStatus",e.message,"error")));
    $("addGarageVehicle").addEventListener("click",()=>addGarage().catch(e=>say("garageStatus",e.message,"error")));
    $("saveInspection").addEventListener("click",()=>saveInspection().catch(e=>say("inspectionStatus",e.message,"error")));
    $("inspectionOverall").addEventListener("change",()=>{});
    $("decodeVin").addEventListener("click",decodeVin);
    $("vinInput").addEventListener("input",()=>{$("vinInput").value=cleanVin($("vinInput").value);});
    $("vinRefresh").addEventListener("click",()=>loadVinHistory().catch(e=>say("vinStatus",e.message,"error")));
    $("inspectionRefresh").addEventListener("click",()=>loadInspectionHistory().catch(e=>say("inspectionStatus",e.message,"error")));
    $("garageRefresh").addEventListener("click",()=>loadGarage().catch(e=>say("garageStatus",e.message,"error")));
    $("runCompare").addEventListener("click",()=>compareVersions().catch(e=>say("compareStatus",e.message,"error")));
  }
  async function init() {
    try {
      await requireSession();
      bindEvents();renderCheckList();
      await loadCatalog();
      if(state.session){
        await Promise.all([loadScans(),loadGarage(),loadInspectionHistory(),loadVinHistory()]);
        await loadSelectedVin();
      }else{
        ["decodeVin","addGarageVehicle","saveInspection","garageRefresh","vinRefresh","inspectionRefresh"].forEach(id=>$(id).disabled=true);
      }
      const tab=new URLSearchParams(location.search).get("tab");if(["catalog","vin","inspect","compare","garage"].includes(tab))activeTab(tab);
      const from=new URLSearchParams(location.search).get("from");if(from&&state.session){$("garageScan").value=from;await useScan();activeTab("garage");}
      if(!state.session)fail("Catálogo disponible. Iniciá sesión desde el escáner para activar el lector VIN, tu garaje y las inspecciones.");
    } catch(e) { fail("No se pudo iniciar JARVIS: "+(e.message||"error desconocido")); }
  }
  init();
})();