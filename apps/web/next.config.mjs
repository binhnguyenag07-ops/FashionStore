const api = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4100';
export default {
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() { return [{ source: '/api/:path*', destination: api + '/api/:path*' }]; },
};
