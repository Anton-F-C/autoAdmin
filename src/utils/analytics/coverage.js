// Approximate radial coverage on the sphere, not a road-network travel-time area.
export function coveragePolygon(latitude, longitude, radiusKm, segments = 64) {
  if (![latitude,longitude,radiusKm].every(Number.isFinite) || Math.abs(latitude)>90 ||
      Math.abs(longitude)>180 || radiusKm <= 0 || radiusKm > 1000) return null;
  const rad = Math.PI / 180;
  const lat = latitude * rad, lon = longitude * rad, distance = radiusKm / 6371.0088;
  const ring = Array.from({length:segments},(_,i)=>{
    const bearing = i / segments * Math.PI * 2;
    const nextLat = Math.asin(Math.sin(lat)*Math.cos(distance)+Math.cos(lat)*Math.sin(distance)*Math.cos(bearing));
    const nextLon = lon + Math.atan2(Math.sin(bearing)*Math.sin(distance)*Math.cos(lat),Math.cos(distance)-Math.sin(lat)*Math.sin(nextLat));
    return [nextLon / rad, nextLat / rad];
  });
  ring.push([...ring[0]]);
  return { type:'Polygon', coordinates:[ring] };
}
