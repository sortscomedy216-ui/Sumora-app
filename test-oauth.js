import http from 'http';

http.get('http://localhost:3000/api/auth/google/login', (res) => {
  console.log('STATUS:', res.statusCode);
  console.log('HEADERS:', JSON.stringify(res.headers, null, 2));
  if (res.headers.location) {
    const loc = res.headers.location;
    console.log('LOCATION:', loc);
    try {
      const parsed = new URL(loc);
      console.log('Query Params:');
      for (const [key, value] of parsed.searchParams.entries()) {
        console.log(`  ${key}: ${value}`);
      }
    } catch (e) {
      console.error(e);
    }
  }
}).on('error', (e) => {
  console.error(`Got error: ${e.message}`);
});
