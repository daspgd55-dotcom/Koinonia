import React, {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function VisitMap({longitude,latitude,name}){
  const container=useRef(null), [failed,setFailed]=useState(false);
  useEffect(()=>{
    setFailed(false);
    const center=[latitude,longitude], map=L.map(container.current,{scrollWheelZoom:false}).setView(center,16);
    L.tileLayer(import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).on('tileerror',()=>setFailed(true)).on('tileload',()=>setFailed(false)).addTo(map);
    L.marker(center,{title:name,icon:L.divIcon({className:'church-pin',html:'✝',iconSize:[32,38],iconAnchor:[16,38]})}).addTo(map);
    const observer=new ResizeObserver(()=>map.invalidateSize({pan:false}));
    observer.observe(container.current);
    return ()=>{observer.disconnect();map.remove();};
  },[latitude,longitude,name]);
  return <div className="visit-map"><div className="visit-map-canvas" ref={container} role="region" aria-label={'Mapa de ubicación de '+name}/>{failed&&<small role="status">No se pudo cargar el mapa completo. Puedes usar «Cómo llegar».</small>}</div>;
}
