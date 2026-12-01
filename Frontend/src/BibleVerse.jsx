import React from 'react';

const verses = {
  home: ['Hechos 2:42','NVI','Se mantenían firmes en la enseñanza de los apóstoles, en la comunión, en el partimiento del pan y en la oración.'],
  visit: ['Romanos 15:7','RVR1960','Por tanto, recibíos los unos a los otros, como también Cristo nos recibió, para gloria de Dios.'],
  ministries: ['1 Corintios 12:12–14','NVI','De hecho, aunque el cuerpo es uno solo, tiene muchos miembros […]'],
  friends: ['1 Tesalonicenses 5:11','NVI','Por eso, anímense y edifíquense unos a otros, tal como lo vienen haciendo.'],
  testimony: ['Salmos 66:16','NVI','Vengan ustedes, temerosos de Dios, escuchen, que voy a contarles todo lo que él ha hecho por mí.'],
  collaboration: ['Hebreos 10:24','NVI','Preocupémonos los unos por los otros, a fin de estimularnos al amor y a las buenas obras.'],
  team: ['1 Pedro 4:10','RVR1960','Cada uno según el don que ha recibido, minístrelo a los otros, como buenos administradores de la multiforme gracia de Dios.'],
};

export default function BibleVerse({place}){
  const [reference,version,quote]=verses[place];
  const params=new URLSearchParams({search:reference.replace('–','-'),version});
  return <figure className="community-verse"><blockquote>«{quote}»</blockquote><figcaption><a href={'https://www.biblegateway.com/passage/?'+params} target="_blank" rel="noopener noreferrer">{reference} ({version})</a></figcaption></figure>;
}
