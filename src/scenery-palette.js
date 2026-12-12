import { clamp } from "./math.js";

const colors = {
  city: [[7,19,49],[32,66,103],[14,34,61],[45,72,100],[5,14,32],[105,153,186],[204,225,249]],
  bridge: [[249,57,9],[192,23,11],[69,10,19],[161,32,14],[26,7,16],[255,110,27],[255,206,169]],
  forest: [[12,81,238],[12,46,174],[4,10,48],[17,67,180],[3,8,33],[41,137,255],[178,205,255]],
  canal: [[9,36,55],[14,83,104],[6,33,49],[27,74,94],[4,19,32],[70,170,174],[188,234,232]],
  garden: [[10,35,37],[33,86,63],[8,34,29],[39,84,66],[6,23,21],[114,158,84],[212,232,177]],
  cave: [[7,15,32],[16,52,75],[6,24,39],[25,67,85],[4,14,26],[46,126,150],[171,225,239]],
  observatory: [[21,24,64],[62,63,118],[20,27,64],[57,63,102],[13,17,36],[136,132,195],[222,221,255]],
  mills: [[182,118,53],[166,112,46],[53,44,31],[115,90,54],[30,25,26],[233,174,79],[255,223,168]],
  lanternworks: [[44,19,51],[132,48,100],[41,19,41],[118,45,87],[24,12,30],[221,106,157],[253,191,221]],
  harbor: [[9,27,44],[31,78,95],[6,28,44],[32,75,92],[6,19,32],[95,158,162],[198,230,230]],
  station: [[28,28,51],[97,65,84],[32,24,45],[93,64,76],[19,16,30],[189,119,108],[246,211,175]],
  home: [[40,25,48],[131,69,69],[57,35,48],[95,54,66],[21,15,34],[217,137,82],[255,219,178]],
};
const roles = ["top", "mid", "bottom", "far", "near", "air", "light"];

export function locationPalette(region, variation = 0) {
  const ramp = colors[region] || colors.city;
  return Object.fromEntries(roles.map((role, i) => [
    role,
    ramp[i].map((value, channel) => clamp(value + variation * (channel === 0 ? .8 : .25), 0, 255)),
  ]));
}

export function blendLocationPalettes(weights) {
  return Object.fromEntries(roles.map((role, i) => {
    const color = [0, 0, 0];
    for (const [region, weight] of Object.entries(weights)) {
      if (!weight) continue;
      const shade = colors[region][i];
      for (let channel = 0; channel < 3; channel++) color[channel] += shade[channel] * weight;
    }
    return [role, color];
  }));
}
