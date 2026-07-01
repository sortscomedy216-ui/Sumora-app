import https from 'https';

const url = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=1027856984949-6dblgr9ktjfq6souoi81019vnej3aubk.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fapi.sumora.vedoworld.in%2Fapi%2Fauth%2Fgoogle%2Fcallback&response_type=code&scope=email%20profile&access_type=offline&prompt=select_account&code_challenge=Kh8_74m6dDscLIjZKYh21tlzbe2g8K9Yaz2LdyGYV9Q&code_challenge_method=S256';

https.get(url, (res) => {
  console.log('STATUS:', res.statusCode);
  console.log('HEADERS:', JSON.stringify(res.headers, null, 2));
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('BODY:', data.substring(0, 1000));
  });
}).on('error', (e) => {
  console.error(`Got error: ${e.message}`);
});
