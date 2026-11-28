export function hasFeature(
  features: string[] = [],
  feature: string
) {
  return features.some(
    (f) =>
      f.toLowerCase() ===
      feature.toLowerCase()
  );
}