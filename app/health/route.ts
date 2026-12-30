export const dynamic = 'force-dynamic';
// Deliberately skips the database, so health checks do not keep a free database awake.
export const GET = () => new Response('ok');
