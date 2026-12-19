export function isMapsLive(): boolean {
  return Boolean(process.env.MAPS_API_KEY?.trim());
}

export function getEmbedMapUrl(lat: number, lng: number, label: string): string | null {
  const apiKey = process.env.MAPS_API_KEY?.trim();
  if (!apiKey) return null;
  const query = encodeURIComponent(`${lat},${lng} (${label})`);
  return `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${query}&zoom=11`;
}
