const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');

const target = `  // Rate limiter for OTP requests (in-memory, mapping email to timestamp)
  const otpRateLimit = new Map<string, number>();`;

const replacement = `  // Rate limiter for OTP requests (in-memory, mapping email to timestamp)
  const otpRateLimit = new Map<string, number>();
  
  // Daily Global Limit
  let dailyOtpCount = 0;
  let lastOtpResetDate = new Date().toDateString();`;

code = code.replace(target, replacement);

const target2 = `      // 1. Rate Limiting (Prevent spam, limit to 1 request per 60 seconds)
      const now = Date.now();`;

const replacement2 = `      // 0. Daily Limit check
      const currentDate = new Date().toDateString();
      if (currentDate !== lastOtpResetDate) {
        dailyOtpCount = 0;
        lastOtpResetDate = currentDate;
      }
      if (dailyOtpCount >= 300) {
        return res.status(429).json({ error: "login time out" });
      }

      // 1. Rate Limiting (Prevent spam, limit to 1 request per 60 seconds)
      const now = Date.now();`;

code = code.replace(target2, replacement2);

// Increment limit when sending OTP
const target3 = `      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {`;
const replacement3 = `      dailyOtpCount++;
      console.log(\`[OTP] Daily OTP count is now \${dailyOtpCount}/300\`);
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {`;
code = code.replace(target3, replacement3);

// And we also have request-otp for forgot-password
const target4 = `      // 2. Prevent spam (Rate limiting for password reset)
      const now = Date.now();`;
const replacement4 = `      // 0. Daily Limit check
      const currentDate = new Date().toDateString();
      if (currentDate !== lastOtpResetDate) {
        dailyOtpCount = 0;
        lastOtpResetDate = currentDate;
      }
      if (dailyOtpCount >= 300) {
        return res.status(429).json({ error: "login time out" });
      }

      // 2. Prevent spam (Rate limiting for password reset)
      const now = Date.now();`;

code = code.replace(target4, replacement4);

const target5 = `      // 4. Send Email via Brevo
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email"`;
const replacement5 = `      // 4. Send Email via Brevo
      dailyOtpCount++;
      console.log(\`[OTP] Daily OTP count is now \${dailyOtpCount}/300\`);
      const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email"`;

code = code.replace(target5, replacement5);


fs.writeFileSync('server.ts', code);
console.log("Patched server.ts /request-otp limit");
