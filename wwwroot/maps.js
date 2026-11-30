'use strict';
window.MozMaps=(()=>{let maps=[],interacting=0;const fleetViews=new Map(),routeViews=new Map();
const clean=()=>{for(const state of fleetViews.values())for(const entry of state.plateMarkers.values())entry.marker.remove();for(const m of maps){try{m.remove()}catch{}}maps=[];interacting=0;fleetViews.clear();routeViews.clear()};
const coord=p=>[Number(p.lon??p.lastLon),Number(p.lat??p.lastLat)];
const valid=p=>p&&Number.isFinite(coord(p)[0])&&Number.isFinite(coord(p)[1])&&(p.lon??p.lastLon)!=null&&(p.lat??p.lastLat)!=null;
const collection=features=>({type:'FeatureCollection',features});
const point=(p,properties={})=>({type:'Feature',geometry:{type:'Point',coordinates:coord(p)},properties});
function map(id,points){const el=document.getElementById(id);if(!el)return null;if(!window.maplibregl){el.textContent='Mapa indisponível neste dispositivo.';return null}let m;try{m=new maplibregl.Map({container:el,style:'https://tiles.openfreemap.org/styles/liberty',center:[-50.3,-27.8],zoom:5,attributionControl:true});m.addControl(new maplibregl.NavigationControl(),'top-right');if(typeof maplibregl.ScaleControl==='function')m.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-left');m.on('movestart',()=>interacting++);m.on('moveend',()=>interacting=Math.max(0,interacting-1));const ps=points.filter(valid);if(ps.length){const bounds=new maplibregl.LngLatBounds();ps.forEach(p=>bounds.extend(coord(p)));m.fitBounds(bounds,{padding:48,maxZoom:14,duration:0})}maps.push(m);return m}catch{el.textContent='Não foi possível inicializar o mapa.';return null}}
function source(m,name,data){m.addSource(name,{type:'geojson',data})}
function markers(m,name,features,color){source(m,name,collection(features));m.addLayer({id:name,type:'circle',source:name,paint:{'circle-color':color,'circle-radius':7,'circle-stroke-color':'#ffffff','circle-stroke-width':2}});m.on('click',name,e=>{if(!e.features?.length)return;const f=e.features[0],div=document.createElement('div');div.textContent=f.properties.label||'Posição registrada';new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(div).addTo(m)});m.on('mouseenter',name,()=>m.getCanvas().style.cursor='pointer');m.on('mouseleave',name,()=>m.getCanvas().style.cursor='')}
function syncPlateMarkers(state){
 const keep=new Set(),groups=new Map();
 for(const f of state.data.features){const key=f.geometry.coordinates.map(x=>Number(x).toFixed(5)).join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f)}
 for(const group of groups.values()){
 group.sort((a,b)=>String(a.properties.tripId).localeCompare(String(b.properties.tripId)));
 group.forEach((f,i)=>{
 const id=f.properties.tripId,props=f.properties,coords=f.geometry.coordinates,offset=[0,-12-i*32];keep.add(id);let e=state.plateMarkers.get(id);
 if(!e){const button=document.createElement('button');button.type='button';button.className='fleet-plate';const text=document.createElement('span');button.append(text);button.onclick=ev=>{ev.stopPropagation();if(state.openTrip)state.openTrip(id)};const marker=new maplibregl.Marker({element:button,anchor:'bottom',offset}).setLngLat(coords).addTo(state.map);e={marker,button,text};state.plateMarkers.set(id,e)}
 const coordKey=coords.join(',');if(e.coordKey!==coordKey){e.marker.setLngLat(coords);e.coordKey=coordKey}
 if(e.offset!==offset[1]){e.marker.setOffset(offset);e.offset=offset[1]}
 if(e.text.textContent!==props.plate)e.text.textContent=props.plate;
 e.button.classList.toggle('is-stale',props.stale);e.button.title=props.label;e.button.setAttribute('aria-label','Abrir viagem: '+props.label);
 });
 }
 for(const [id,e] of state.plateMarkers)if(!keep.has(id)){e.marker.remove();state.plateMarkers.delete(id)}
}
function fleet(id,trips,openTrip){
 const el=document.getElementById(id);if(!el)return;
 const ps=trips.filter(valid),features=ps.map(p=>point(p,{tripId:p.id,plate:(p.tractor||'').trim()||'Sem placa',stale:!!p.stale,label:(p.tripReference||p.container||p.code)+' · '+(p.tractor||'Sem placa')+' · '+p.status+' · '+(p.lastFix?new Date(p.lastFix).toLocaleString('pt-BR'):'Sem horário')+(p.stale?' · Última posição conhecida':'')})),data=collection(features),signature=JSON.stringify(data);
 let state=fleetViews.get(id);
 if(state&&state.el===el){state.openTrip=openTrip;if(state.signature===signature)return;state.data=data;state.signature=signature;const src=state.map.getSource('vehicles');if(src){src.setData(data);syncPlateMarkers(state)}if(!state.fitted&&ps.length){state.fitted=true;const bounds=new maplibregl.LngLatBounds();ps.forEach(p=>bounds.extend(coord(p)));state.map.fitBounds(bounds,{padding:48,maxZoom:14,duration:0});}return;}
 const instance=map(id,ps);if(!instance)return;
 state={el,map:instance,data,signature,fitted:ps.length>0,openTrip,plateMarkers:new Map()};fleetViews.set(id,state);
 instance.on('load',()=>{if(fleetViews.get(id)!==state)return;
 source(instance,'vehicles',state.data);
 const color=['case',['get','stale'],'#ca821f','#5546bd'];
 instance.addLayer({id:'vehicles',type:'circle',source:'vehicles',paint:{'circle-color':color,'circle-radius':10,'circle-stroke-color':'#ffffff','circle-stroke-width':2}});
 syncPlateMarkers(state);
 const open=e=>{if(!e.features?.length)return;const f=e.features[0],div=document.createElement('div'),label=document.createElement('div');label.textContent=f.properties.label||'Posição registrada';div.append(label);if(state.openTrip&&f.properties.tripId){const button=document.createElement('button');button.type='button';button.textContent='Abrir viagem';button.className='map-open-trip';button.onclick=()=>state.openTrip(f.properties.tripId);div.append(button)}new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(div).addTo(instance)};
 instance.on('click','vehicles',open);
 for(const layer of ['vehicles']){instance.on('mouseenter',layer,()=>instance.getCanvas().style.cursor='pointer');instance.on('mouseleave',layer,()=>instance.getCanvas().style.cursor='')}
 });
}
function circle(p){if(p.polygon){try{const c=JSON.parse(p.polygon).map(a=>[a[1],a[0]]);if(c.length>=3){c.push(c[0]);return{type:'Feature',geometry:{type:'Polygon',coordinates:[c]},properties:{label:p.label||p.name}}}}catch{}}const [lon,lat]=coord(p),r=Number(p.radius||100),a=[];for(let i=0;i<=64;i++){const t=i/64*2*Math.PI;a.push([lon+Math.cos(t)*r/(111320*Math.max(.01,Math.cos(lat*Math.PI/180))),lat+Math.sin(t)*r/111320])}return{type:'Feature',geometry:{type:'Polygon',coordinates:[a]},properties:{label:p.label||p.name}}}
function fences(m,ps){source(m,'fences',collection(ps.filter(valid).map(circle)));m.addLayer({id:'fence-fill',type:'fill',source:'fences',paint:{'fill-color':'#8b5cf6','fill-opacity':.17}});m.addLayer({id:'fence-line',type:'line',source:'fences',paint:{'line-color':'#7348d5','line-width':2}})}
function observedLines(fixes,gap){const lines=[];let segment=[],prev=null;for(const p of fixes.filter(valid)){if(prev){const dt=(new Date(p.at)-new Date(prev.at))/1000,metres=Math.hypot((p.lat-prev.lat)*111320,(p.lon-prev.lon)*111320*Math.cos(p.lat*Math.PI/180));if(dt<=0||dt>Math.min(gap,20)||p.trackingSince!==prev.trackingSince||metres>200){if(segment.length>1)lines.push(segment);segment=[]}}segment.push(coord(p));prev=p}if(segment.length>1)lines.push(segment);return lines}
const lineFeatures=lines=>collection(lines.filter(x=>x.length>=2).map(coordinates=>({type:'Feature',geometry:{type:'LineString',coordinates},properties:{}})));
function route(id,fixes,stages,gap,plan,stops=[],matched=[]){
 const el=document.getElementById(id);if(!el)return;const ps=fixes.filter(valid);
 let planned=[];if(plan?.coordinates){try{planned=[JSON.parse(plan.coordinates).map(p=>[p[1],p[0]])]}catch{}}
 const layers={fences:collection(stages.filter(valid).map(circle)),planned:lineFeatures(planned),matched:lineFeatures(matched),evidence:collection(ps.map(p=>point(p,{}))),stages:collection(stages.filter(valid).map(p=>point(p,{label:p.label}))),stops:collection(stops.filter(valid).map((p,i)=>point(p,{label:'Parada '+(i+1)+' · '+Math.floor(p.durationSeconds/3600)+'h '+Math.floor(p.durationSeconds%3600/60)+'min · '+(p.stageLabel||'Fora de etapa registrada')+' · '+new Date(p.start).toLocaleString('pt-BR')}))),last:collection(ps.length?[point(ps.at(-1),{label:'Última posição registrada'})]:[])};
 let state=routeViews.get(id);
 if(state&&state.el===el){for(const [name,data] of Object.entries(layers)){const sig=JSON.stringify(data);if(state.signatures[name]===sig)continue;state.signatures[name]=sig;state.layers[name]=data;const src=state.map.getSource(name);if(src)src.setData(data)}return;}
 const m=map(id,[...ps,...stages,...stops]);if(!m)return;state={el,map:m,layers,signatures:Object.fromEntries(Object.entries(layers).map(([k,v])=>[k,JSON.stringify(v)]))};routeViews.set(id,state);
 m.on('load',()=>{if(routeViews.get(id)!==state)return;
 const L=state.layers,addLine=(name,color,width,dash)=>{source(m,name,L[name]);m.addLayer({id:name+'-line',type:'line',source:name,paint:{'line-color':color,'line-width':width,...(dash?{'line-dasharray':dash}:{})}})};
 source(m,'fences',L.fences);m.addLayer({id:'fence-fill',type:'fill',source:'fences',paint:{'fill-color':'#8b5cf6','fill-opacity':.12}});m.addLayer({id:'fence-line',type:'line',source:'fences',paint:{'line-color':'#7348d5','line-width':2}});
 addLine('planned','#7954b8',3,[2,2]);addLine('matched','#2461db',5);
 source(m,'evidence',L.evidence);m.addLayer({id:'gps-evidence-points',type:'circle',source:'evidence',paint:{'circle-color':'#7d8799','circle-radius':2.4,'circle-opacity':0.8}});
 markers(m,'stages',L.stages.features,'#da9c37');markers(m,'stops',L.stops.features,'#b33e43');markers(m,'last',L.last.features,'#1b956d');
 });
}
function fence(id,places){const m=map(id,places);if(!m)return;m.on('load',()=>{fences(m,places);markers(m,'places',places.filter(valid).map(p=>point(p,{label:p.name})),'#7348d5');source(m,'draft',collection([]));m.addLayer({id:'draft-fence',type:'fill',source:'draft',paint:{'fill-color':'#1455ff','fill-opacity':.3}});const form=document.getElementById('placeForm');const update=()=>{const p={lat:Number(form.elements.lat.value),lon:Number(form.elements.lon.value),radius:Number(form.elements.radius.value),polygon:form.elements.polygon.value};if(form.elements.lat.value&&form.elements.lon.value&&valid(p))m.getSource('draft').setData(collection([circle(p)]))};for(const field of ['lat','lon','radius','polygon'])form.elements[field].addEventListener('change',update);m.on('click',e=>{form.elements.lat.value=e.lngLat.lat.toFixed(7);form.elements.lon.value=e.lngLat.lng.toFixed(7);update()})})}
function plan(id,places){const m=map(id,places);if(!m)return;m.on('load',()=>{markers(m,'plan-places',places.filter(valid).map(p=>point(p,{label:p.name})),'#9b723d');const form=document.getElementById('tripForm');const area=form.elements.plannedRoute;const get=()=>{try{return JSON.parse(area.value)||[]}catch{return []}};source(m,'draft-plan',collection([]));m.addLayer({id:'draft-line',type:'line',source:'draft-plan',paint:{'line-color':'#7755e8','line-width':4}});const update=()=>{const pts=get().map(p=>[p[1],p[0]]);m.getSource('draft-plan').setData(collection(pts.length>=2?[{type:'Feature',geometry:{type:'LineString',coordinates:pts},properties:{}}]:[]))};m.on('click',e=>{const pts=get();pts.push([Number(e.lngLat.lat.toFixed(7)),Number(e.lngLat.lng.toFixed(7))]);area.value=JSON.stringify(pts);update()});area.addEventListener('change',update);document.getElementById('clearPlan').onclick=()=>{area.value='';update()}})}
function fitFleet(id){const state=fleetViews.get(id);if(!state||!state.data.features.length)return;const bounds=new maplibregl.LngLatBounds();state.data.features.forEach(f=>bounds.extend(f.geometry.coordinates));state.map.fitBounds(bounds,{padding:48,maxZoom:14,duration:250});}
return{clear:clean,fleet,fitFleet,route,fence,plan,observedLines,resize:()=>maps.forEach(m=>m.resize()),isInteracting:()=>interacting>0};})();