const maxAvatarBytes = 100_000;

export function profileChanges(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || !Object.keys(value).length || Object.keys(value).some(k=>!['phone','avatarUrl'].includes(k))) return null;
  const changes = {};
  if (Object.hasOwn(value,'phone')) {
    if (value.phone !== null && typeof value.phone !== 'string') return null;
    const phone = value.phone?.trim() || null;
    if (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) return null;
    changes.phone = phone;
  }
  if (Object.hasOwn(value,'avatarUrl')) {
    if (value.avatarUrl === null) changes.avatar_url = null;
    else {
      if (typeof value.avatarUrl !== 'string' || value.avatarUrl.length > 140_000 ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.avatarUrl)) return null;
      const base64 = value.avatarUrl.slice('data:image/jpeg;base64,'.length);
      const bytes = Buffer.from(base64,'base64');
      if (bytes.length < 4 || bytes.length > maxAvatarBytes || bytes.toString('base64') !== base64 ||
        bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null;
      changes.avatar_url = value.avatarUrl;
    }
  }
  return changes;
}
