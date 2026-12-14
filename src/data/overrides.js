// Variants acceptades que no es poden deduir del text del full.
//
// El camp `spoken` de l'índex ja resol la majoria d'alternatives amb barra
// ("to begin with, to start with"), però hi ha casos on llegir les paraules
// en veu alta o separar per comes produeix respostes massa curtes o errònies.
// Aquestes llistes són la llista completa de variants acceptades per entrada.

export const ENGLISH_VARIANT_OVERRIDES = Object.freeze({
  // "however, nevertheless, (and) yet": el parèntesi fa que "yet" també valgui.
  17: ['however', 'nevertheless', 'and yet', 'yet'],
  // "talking of / about" no vol dir que "about" tot sol sigui el connector.
  34: ['talking of', 'talking about'],
  // "in the past / the future": la segona forma necessita la preposició.
  50: ['in the past', 'in the future', 'the future'],
  // Les alternatives necessiten la preposició i l'article de cada forma.
  82: ['on a journey', 'on a trip', 'on an excursion', 'on holiday'],
});

export const CATALAN_VARIANT_OVERRIDES = Object.freeze({
  // "en alguns / la majoria de casos": les paraules compartides s'han de repetir.
  41: ['en alguns casos', 'en la majoria de casos'],
  // "en temps passat / futur": "futur" tot sol no és una locució completa.
  50: ['en temps passat', 'en el futur', 'en futur'],
  // "de viatge / excursió / vacances": s'accepten les formes amb preposició.
  82: ['de viatge', "d'excursió", 'excursió', 'de vacances', 'vacances'],
});
