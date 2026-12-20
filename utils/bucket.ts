export function notFound() {
  return new Response("Not found", { status: 404 });
}

export function resolveBucket(env, request) {
  const driveid = new URL(request.url).hostname.replace(/\..*/, "");
  return env[driveid] || env["BUCKET"];
}

export function parseBucketPath(context): [any, string] {
  const { request, env, params } = context;

  const pathSegments = (params.path || []) as String[];
  const path = decodeURIComponent(pathSegments.join("/"));

  return [resolveBucket(env, request), path];
}
