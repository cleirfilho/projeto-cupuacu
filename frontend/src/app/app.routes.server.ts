import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'login', renderMode: RenderMode.Prerender },
  { path: 'recuperar-senha', renderMode: RenderMode.Prerender },
  {
    path: 'redefinir-senha',
    renderMode: RenderMode.Server,
    headers: { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' },
  },
  {
    path: 'cadastro',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-store' },
  },
  {
    path: 'termos-de-uso',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-store' },
  },
  {
    path: 'politica-de-privacidade',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-store' },
  },
  {
    path: 'ativar-conta',
    renderMode: RenderMode.Server,
    headers: { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' },
  },
  {
    path: 'blog',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-cache' },
  },
  {
    path: 'blog/:slug',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-cache' },
  },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Client },
];
