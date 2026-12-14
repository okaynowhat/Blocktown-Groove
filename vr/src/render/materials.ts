import { MeshBasicMaterial } from 'three';

/** Unlit vertex-coloured material shared by the city, figures and props. */
export const blockyMaterial = new MeshBasicMaterial({ vertexColors: true });

/** The same, without fog, for things in the sky. */
export const skyMaterial = new MeshBasicMaterial({ vertexColors: true, fog: false });
