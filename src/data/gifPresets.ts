/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GifPreset {
  id: string;
  title: string;
  category: 'gaming' | 'action' | 'anime' | 'reaction' | 'humour' | 'retro';
  url: string;
  tags: string[];
  fps: number;
}

export const GIF_PRESETS: GifPreset[] = [
  {
    id: 'gif_cyber_drive',
    title: 'Course Automobile Nuit 60 FPS',
    category: 'action',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExOHp1M3Nyc2Vld3ptbTZ1bzJ6ZXR3aWZoa2dpZ3M0NXc4ZzRhODk4NyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/3oKIPnAiaMCws8nOsE/giphy.gif',
    tags: ['Vitesse', 'AeroModern', '60FPS', 'Course'],
    fps: 60,
  },
  {
    id: 'gif_pixel_adventure',
    title: 'Aventure Pixel Art Rétro',
    category: 'gaming',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExcTYxejR2bzFjcXpkY3k4bXh2MnJ4dWtya2dwaWhra2N4ZWZqMmd6NyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l0HlTy9x8FxD6cXGo/giphy.gif',
    tags: ['PixelArt', 'Gaming', 'Arcade', 'MultiScroll'],
    fps: 60,
  },
  {
    id: 'gif_saiyan_energy',
    title: 'Super Saiyan Ki Incandescent',
    category: 'anime',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExeWZqcjZscjY2a2R4cXZ5cWF3MWkzdTF0N3YxMDlsbXg5YmN5MXdzaCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/GRSnxyhJnPsaQy9YLn/giphy.gif',
    tags: ['Anime', 'Saiyan', 'Shonen', 'PowerUp'],
    fps: 60,
  },
  {
    id: 'gif_synth_sunset',
    title: 'Sunset Synthwave Drive 1986',
    category: 'retro',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExd2RveDdrODJidGJ6d2FocmFpNXFubTNudnRkYjlnNzN5YWl2NGFjNyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/d3mlE7uhX8KFgEmY/giphy.gif',
    tags: ['Synthwave', 'Aero7', 'Windows11', 'Retrowave'],
    fps: 60,
  },
  {
    id: 'gif_matrix_rain',
    title: 'Pluie Digitale Matrix Code',
    category: 'retro',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMTI0amR6anEzN3dzaHFlMmpsMnZ2cW9udjZudGttOXhrcWp3eXp4ZyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/sULKEgDXZym9jGrEOA/giphy.gif',
    tags: ['Matrix', 'Code', 'Hacker', 'Terminal'],
    fps: 60,
  },
  {
    id: 'gif_boss_fight',
    title: 'Boss Fight Épique 16-Bit',
    category: 'gaming',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExY3RzOWE5NXRma3R1NDd4Y3JqZ3R5d2NxdjB1dzRxeGZ3aXZwN3NvaCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/26AHG5KGFxSkUWw1i/giphy.gif',
    tags: ['BossFight', 'Action', 'Arcade', 'Victory'],
    fps: 60,
  },
  {
    id: 'gif_epic_win',
    title: 'Célébration Victoire GG',
    category: 'reaction',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExbzFxdGFhNTRtOGE3M2hkczFua2lhdTFodmhpeXJtczA4NnhqODdzZSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/artj92V8o75VPL7AeQ/giphy.gif',
    tags: ['GG', 'Win', 'Victoire', 'Gaming'],
    fps: 60,
  },
  {
    id: 'gif_cyber_cat',
    title: 'Chat Stylé Lunettes Disco',
    category: 'humour',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExOTdtc2RsaWRyY2pvcGtxNmtzOTgxcGgxbXBvaDJ3djQ3ZTZ5Y2FidyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/ICOgUNjpvO0PC/giphy.gif',
    tags: ['Chat', 'Disco', 'Mignon', 'Vibes'],
    fps: 60,
  },
];
