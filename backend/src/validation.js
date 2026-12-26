export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT = 2000;
export const MAX_COMMENT = 500;
export const clean = value => typeof value === 'string' ? value.trim() : '';
export const emailValid = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;

export function validImage(value) {
  if (typeof value !== 'string') return false;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 || match[2].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || bytes.toString('base64') !== match[2]) return false;
  if (match[1] === 'jpeg') return bytes.subarray(0, 3).equals(Buffer.from([255,216,255]));
  if (match[1] === 'png') return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  return bytes.length >= 12 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
}

export function validatePost(body = {}) {
  const text = clean(body.text);
  const image = body.image ?? '';
  if (body.text != null && typeof body.text !== 'string') return {error:'Text must be a string.'};
  if (typeof image !== 'string' || (image && !validImage(image))) return {error:'Choose a JPEG, PNG or WebP image up to 2 MB.'};
  if (!text && !image) return {error:'Write something or add a photo.'};
  if (text.length > MAX_TEXT) return {error:'Posts can contain up to 2,000 characters.'};
  return {text,image};
}

export function validateProfile(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {error:'Invalid profile data.'};
  const result = {};
  if (body.username !== undefined) {
    const username = clean(body.username);
    if (username.length < 2 || username.length > 40) return {error:'Use a username between 2 and 40 characters.'};
    result.username = username;
  }
  if (body.bio !== undefined) {
    if (typeof body.bio !== 'string' || body.bio.trim().length > 500) return {error:'Bio must be 500 characters or fewer.'};
    result.bio = body.bio.trim();
  }
  if (body.profileImage !== undefined) {
    if (typeof body.profileImage !== 'string' || (body.profileImage && !validImage(body.profileImage))) return {error:'Choose a JPEG, PNG or WebP image up to 2 MB.'};
    result.profileImage = body.profileImage;
  }
  if (!Object.keys(result).length) return {error:'Provide a username, bio or profile picture to update.'};
  return result;
}
