// Decode only the in-memory bearer and correlate it with an actual protected request.
const inspectionButton = document.createElement('button');
inspectionButton.type = 'button';
inspectionButton.textContent = 'Inspect JWT structure safely';
inspectionButton.id = 'inspectJwt';
const inspectionOutput = document.createElement('pre');
inspectionOutput.id = 'jwtInspection';
inspectionOutput.hidden = true;
inspectionOutput.style.maxHeight = 'none';
inspectionOutput.style.fontSize = '14px';
inspectionOutput.style.lineHeight = '1.45';
inspectionOutput.style.whiteSpace = 'pre-wrap';
inspectionOutput.setAttribute('aria-live', 'polite');
document.getElementById('identity').append(inspectionButton, inspectionOutput);

inspectionButton.onclick = async () => {
  inspectionOutput.hidden = false;
  if (!TOKEN) {
    inspectionOutput.textContent = 'Sign in first. This inspector never creates a test identity or displays a complete token.';
    return;
  }
  try {
    const decode = part => JSON.parse(new TextDecoder().decode(
      Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    const [encodedHeader, encodedPayload, signature] = TOKEN.split('.');
    const header = decode(encodedHeader);
    const payload = decode(encodedPayload);
    const response = await fetch('/api/state', { headers: { authorization: 'Bearer ' + TOKEN } });
    await response.arrayBuffer();
    const claims = {
      sub: String(payload.sub).split(':')[0] + ':[subject identifier hidden]',
      iss: payload.iss, aud: payload.aud,
      iat: payload.iat, exp: payload.exp,
      provider: payload.provider, role: payload.role,
      sid: '[session identifier hidden]', jti: '[token identifier hidden]'
    };
    inspectionOutput.textContent = [
      'Observed: ' + new Date().toISOString(),
      'Actual in-memory JWT from the current provider login; not a fabricated example.',
      'STRUCTURE: base64url(Header).base64url(Payload).Signature',
      'Header: ' + JSON.stringify(header),
      'Payload (identifiers hidden): ' + JSON.stringify(claims, null, 2),
      'Signature: ' + signature.length + ' base64url characters; value never displayed.',
      'HS256 uses HMAC-SHA256 over encoded Header + "." + encoded Payload.',
      'sub = subject; iss = issuer; aud = intended API; iat = issued at; exp = expiry.',
      'Issued UTC: ' + new Date(payload.iat * 1000).toISOString(),
      'Expires UTC: ' + new Date(payload.exp * 1000).toISOString(),
      'Decoding is not signature verification. Signed content is readable, not encrypted.',
      'Actual backend check: GET /api/state -> HTTP ' + response.status,
      'The backend pins algorithm, signature, issuer, audience, time and active session.'
    ].join('\n');
  } catch {
    inspectionOutput.textContent = 'The current token could not be inspected. No credential value has been displayed.';
  }
};
document.getElementById('logout').addEventListener('submit', () => {
  inspectionOutput.textContent = '';
  inspectionOutput.hidden = true;
});
