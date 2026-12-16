/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      // The chat page is shown inside other websites through widget.js, so it may be framed.
      { source: "/chat/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }] },
      { source: "/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    ];
  },
};
export default nextConfig;
