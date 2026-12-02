import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
const coords = (c) => {
  const p = c.location?.coordinates?.coordinates;
  return p?.length === 2 && p.every(Number.isFinite) ? [p[1], p[0]] : null;
};
const name = (c) => c.identification?.name || 'Comunidad';
export default function ExploreMap({ churches }) {
  const node = useRef(null), [error, setError] = useState(false);
  useEffect(() => {
    const map=L.map(node.current,{scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView([-33.45,-70.65],11),points=[];
    L.tileLayer(import.meta.env.VITE_MAP_TILES||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).on('tileerror',()=>setError(true)).addTo(map);
    churches.forEach(c=>{const p=coords(c);if(!p)return;points.push(p);const link=document.createElement('a');link.href='#/iglesia/'+c._id;link.textContent=name(c);L.marker(p,{icon:L.divIcon({className:'church-pin',html:'✝',iconSize:[32,38],iconAnchor:[16,38]})}).addTo(map).bindPopup(link);});
    if(points.length)map.fitBounds(points,{padding:[35,35],maxZoom:14,animate:false});
    return()=>map.remove();
  },[churches]);
  return <><div className="church-map" ref={node} aria-label="Mapa de las comunidades de esta página"/>{error&&<div className="notice error" role="alert">El fondo del mapa no está disponible. Puedes consultar las comunidades en la lista.</div>}<p className="map-note">Mapa de esta página: {churches.filter(coords).length} de {churches.length} comunidades con coordenadas. Cartografía externa de OpenStreetMap.</p></>;
}
