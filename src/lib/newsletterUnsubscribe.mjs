const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUnsubscribeEmail(rawEmail) {
  if (typeof rawEmail !== 'string') {
    return { valid: false, email: '', reason: 'Missing email address in unsubscribe link.' };
  }
  const trimmed = rawEmail.trim().toLowerCase();
  if (!trimmed || trimmed.length > 255 || !EMAIL_REGEX.test(trimmed)) {
    return { valid: false, email: '', reason: 'This unsubscribe link is invalid or malformed.' };
  }
  return { valid: true, email: trimmed, reason: '' };
}

export function classifyUnsubscribeResult(responseBody) {
  const message = String(responseBody?.message || '').toLowerCase();
  if (message.includes('already unsubscribed')) {
    return 'already_unsubscribed';
  }
  return 'unsubscribed';
}
