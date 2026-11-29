import { expect, it } from 'vitest';
import { authEmail } from './auth-email.js';

it.each([
  ['sign-in', 'Your sign-in code', 'sign in to your account'],
  [
    'email-verification',
    'Verify your email address',
    'verify your email address',
  ],
  ['forget-password', 'Reset your password', 'reset your password'],
  [
    'change-email',
    'Confirm your email change',
    'confirm your new email address',
  ],
] as const)(
  'presents the native %s purpose in both alternatives',
  (type, subject, purpose) => {
    const message = authEmail({
      email: 'reader@example.test',
      otp: '079314',
      type,
    });
    expect(message.to).toBe('reader@example.test');
    expect(message.subject).toBe(subject);
    for (const body of [message.text, message.html]) {
      expect(body).toContain(subject);
      expect(body).toContain(purpose);
      expect(body).toContain('079314');
      expect(body).toContain('5 minutes');
      expect(body).toContain('only be used once');
      expect(body).toContain(
        'If you did not request this code, ignore this email.',
      );
    }
  },
);

it('treats brand, recipient and code as literal text rather than HTML', () => {
  const name = `Acme <img src=x onerror="alert('brand')"> & Co`;
  const email = `reader+<script>alert("recipient")</script>&'@example.test`;
  const otp = `079314</p><img src=x onerror="alert('code')">`;
  const message = authEmail({ email, otp, type: 'sign-in' }, { name });
  expect(message.to).toBe(email);
  for (const value of [name, email, otp]) {
    expect(message.text).toContain(value);
    expect(message.html).not.toContain(value);
  }
  expect(message.html).toContain(
    'Acme &lt;img src=x onerror=&quot;alert(&#39;brand&#39;)&quot;&gt; &amp; Co',
  );
  expect(message.html).toContain(
    'reader+&lt;script&gt;alert(&quot;recipient&quot;)&lt;/script&gt;&amp;&#39;@example.test',
  );
  expect(message.html).toContain(
    '079314&lt;/p&gt;&lt;img src=x onerror=&quot;alert(&#39;code&#39;)&quot;&gt;',
  );
  expect(message.html).not.toMatch(/<(?:script|img)\b/i);
});
