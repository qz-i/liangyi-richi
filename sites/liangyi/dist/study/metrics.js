// Values in points and the display scale have separate meanings. The
// latter is a ratio to the best mean among the simulated alternatives.
export function logGap(points) {
  return Math.log1p(Math.abs(points)/100)/Math.LN2;
}
export const relativeSupport=points=>100/(1+Math.abs(points)/100);
export const impactIndex = points => 100*points**2/(points**2+3000**2);
export function lossFor(pair) {
  const d=Math.max(0,pair.mean);
  if(!d)return 0;
  return d/(1+(1.96*pair.se/d)**2);
}
export const estimatedLoss=(ac,bc)=>Math.max(lossFor(ac),lossFor(bc));
