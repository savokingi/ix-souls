// Each passage starts after the preceding bank. Its landings are described
// by the gap from that bank, width, surface height, and an optional feature.
// The second value is the landing from which the overlook branches upward.
const passages = [
  // Rooftops: terraces, tram depot, chimneys above the river.
  [
    [[[104, 238, 559], [93, 264, 518], [108, 183, 468], [66, 308, 432], [115, 189, 495], [102, 280, 554], [92, 301, 531, "cover"]], 1],
    [[[117, 280, 550], [84, 226, 493], [104, 304, 521], [90, 430, 478, "beam"], [115, 182, 442], [94, 268, 500], [118, 300, 526]], 1],
    [[[104, 225, 502], [101, 287, 453], [115, 221, 404], [110, 252, 449, "breeze"], [95, 169, 482], [99, 245, 523], [114, 330, 549]], 4],
  ],
  // Freight roofs: loading decks, crane gantry, station awnings.
  [
    [[[92, 310, 544], [113, 226, 486], [74, 284, 441, "cover"], [112, 221, 475], [104, 235, 534], [89, 190, 568], [116, 281, 534]], 3],
    [[[105, 242, 491], [112, 394, 458, "beam"], [104, 253, 465], [94, 175, 522], [99, 253, 550], [111, 240, 501], [92, 365, 461]], 4],
    [[[108, 220, 501], [96, 235, 545, "cover"], [113, 260, 568], [98, 201, 519, "breeze"], [101, 184, 461], [95, 281, 414], [108, 346, 469]], 4],
  ],
  // Crow territory: high ridge, attic windows, low tile basin.
  [
    [[[101, 298, 538], [96, 231, 488], [119, 328, 438, "crow"], [90, 200, 411], [105, 276, 455], [101, 189, 523], [82, 293, 558]], 1],
    [[[106, 250, 526], [92, 215, 475], [118, 200, 428, "wood"], [108, 345, 479, "cover"], [86, 185, 515], [105, 319, 556, "crow"], [114, 300, 503]], 2],
    [[[94, 245, 538], [89, 284, 578], [118, 183, 546], [104, 365, 493, "cover"], [91, 222, 439], [110, 249, 392], [117, 310, 437]], 1],
  ],
  // Laundry yards: low shelter, exposed sail loft, downward terraces.
  [
    [[[103, 270, 533, "cover"], [115, 182, 565], [101, 224, 521], [86, 282, 470, "breeze"], [109, 162, 421], [96, 290, 396], [105, 306, 437]], 1],
    [[[116, 220, 483], [88, 232, 435], [112, 298, 387, "breeze"], [103, 452, 425, "beam"], [118, 185, 485], [78, 223, 533], [103, 324, 500]], 4],
    [[[100, 274, 449], [107, 270, 473, "cover"], [91, 214, 535], [113, 225, 576], [96, 180, 533], [115, 263, 477, "breeze"], [92, 306, 448]], 0],
  ],
  // Gutter maze: find the kitten by the cistern, then follow the tile steps.
  [
    [[[91, 272, 536], [104, 191, 483], [114, 235, 432], [105, 294, 485, "breeze"], [81, 182, 547], [108, 270, 583], [100, 310, 531]], 2],
    [[[116, 329, 571, "kitten"], [95, 225, 520], [104, 268, 468], [110, 196, 408], [94, 300, 462, "cover"], [103, 214, 519], [98, 282, 553]], 1],
    [[[98, 242, 500], [103, 310, 470, "crow"], [90, 204, 521], [116, 218, 559], [108, 291, 504], [86, 195, 456], [115, 350, 489]], 3],
  ],
  // Bridge approaches: masonry arches, a second bell span, upper piers.
  [
    [[[98, 319, 562], [115, 198, 518, "wood"], [97, 181, 462, "wood"], [108, 332, 427], [84, 218, 473], [119, 276, 525], [102, 287, 565, "cover"]], 1],
    [[[109, 315, 520], [101, 316, 465], [0, 347, 465, "bell"], [0, 246, 465], [108, 228, 515], [94, 185, 559, "wood"], [111, 336, 513]], 4],
    [[[107, 226, 451], [94, 179, 405], [112, 434, 438, "beam"], [106, 247, 480], [91, 189, 529], [104, 261, 566], [116, 330, 541]], 3],
  ],
  // Wicker ferries: little piers, a high mooring line, stone breakwater.
  [
    [[[102, 315, 522, "basket"], [104, 170, 567, "wood"], [99, 198, 546, "wood"], [110, 223, 509, "wood"], [106, 349, 472], [90, 225, 424], [115, 330, 459]], 4],
    [[[96, 242, 499], [107, 214, 553], [116, 191, 583, "wood"], [95, 293, 541, "breeze"], [117, 234, 478], [104, 188, 426], [87, 316, 470]], 1],
    [[[107, 227, 518], [97, 342, 480, "basket"], [109, 172, 533, "wood"], [106, 191, 522, "wood"], [102, 281, 465], [112, 220, 409], [91, 325, 448]], 4],
  ],
  // Railway: signal boxes before both crossings and a sheltered maintenance walk.
  [
    [[[101, 310, 542, "cover"], [93, 570, 507, "train"], [112, 212, 449], [96, 282, 390], [113, 181, 447], [99, 230, 496], [82, 315, 550]], 2],
    [[[101, 225, 511], [103, 205, 456], [119, 420, 429, "beam"], [105, 293, 482], [83, 163, 538], [108, 216, 576], [114, 330, 550]], 0],
    [[[106, 278, 506], [91, 210, 458], [112, 243, 499, "cover"], [88, 622, 531, "train"], [100, 197, 465], [105, 234, 417], [117, 309, 461]], 4],
  ],
  // Waterworks: sluice rope, keeper's ridge, and high lookouts over the river.
  [
    [[[97, 312, 535], [116, 340, 480], [0, 288, 480, "rope"], [0, 262, 480], [104, 173, 522], [92, 242, 557], [108, 307, 504]], 4],
    [[[112, 247, 456], [105, 192, 403], [95, 290, 363, "cover"], [99, 218, 413], [115, 312, 476, "crow"], [102, 206, 536], [88, 318, 562]], 3],
    [[[102, 280, 518], [114, 180, 460, "wood"], [96, 389, 412, "beam"], [106, 196, 452], [87, 245, 504], [115, 191, 550], [98, 327, 532]], 0],
  ],
  // Root bridges climbing out of two ravines and into the canopy.
  [
    [[[88, 295, 578], [70, 180, 540, "wood"], [101, 211, 480, "wood"], [119, 284, 427], [102, 208, 389, "wood"], [83, 248, 449], [109, 325, 510]], 1],
    [[[116, 225, 561, "cover"], [80, 244, 594], [93, 179, 541, "wood"], [102, 194, 479, "fragile"], [120, 262, 420], [91, 235, 459], [111, 306, 523]], 4],
    [[[106, 280, 548], [93, 233, 497], [106, 198, 431, "wood"], [111, 430, 390, "beam"], [93, 220, 437], [82, 205, 500], [105, 328, 540]], 0],
  ],
  // Stormfall: alternating solid trunks, split branches, then a short ridge.
  [
    [[[109, 235, 555], [112, 180, 508, "fragile"], [93, 244, 463], [106, 175, 411, "fragile"], [88, 278, 465], [115, 226, 526], [104, 342, 563]], 4],
    [[[95, 282, 579], [116, 181, 541, "wood"], [83, 201, 482, "fragile"], [112, 310, 421], [100, 160, 460, "wood"], [93, 274, 512], [114, 310, 553, "cover"]], 1],
    [[[118, 219, 502], [104, 205, 447, "fragile"], [98, 289, 412], [109, 219, 458, "breeze"], [91, 168, 501], [105, 245, 532], [116, 341, 470]], 4],
  ],
  // Nest clearing: ash boughs, hollow logs and the bell on the far ridge.
  [
    [[[106, 252, 529, "cover"], [87, 221, 475], [111, 335, 434, "crow"], [119, 173, 401, "wood"], [96, 241, 449], [102, 209, 511], [93, 306, 557]], 1],
    [[[94, 325, 576], [95, 183, 521, "wood"], [113, 218, 462], [105, 278, 402, "cover"], [106, 215, 449], [112, 195, 506, "fragile"], [92, 305, 550]], 4],
    [[[105, 260, 508], [109, 314, 454], [0, 255, 454, "bell"], [0, 333, 454, "crow"], [101, 226, 503], [116, 197, 555], [96, 348, 534]], 4],
  ],
  // Spruce clearing: kitten on the low roots, then sheltered elevated banks.
  [
    [[[100, 286, 563], [80, 207, 599], [108, 181, 551, "wood"], [119, 296, 490], [91, 217, 430], [109, 250, 478], [95, 328, 524]], 3],
    [[[97, 355, 564, "kitten"], [88, 213, 522], [113, 269, 460], [95, 215, 398], [102, 249, 456], [109, 200, 517], [115, 321, 561, "cover"]], 1],
    [[[112, 273, 534], [86, 191, 477], [108, 257, 423], [117, 321, 470, "crow"], [99, 203, 530], [92, 222, 577], [107, 352, 547]], 4],
  ],
  // Dusk grove: drainage channel, root keeper, branches lit by the new lamp.
  [
    [[[111, 287, 551], [79, 181, 590, "wood"], [97, 245, 546], [107, 228, 485, "wood"], [115, 265, 426], [86, 218, 453], [103, 328, 496]], 1],
    [[[108, 248, 550, "cover"], [103, 324, 496], [0, 362, 496, "guardian"], [0, 259, 496], [117, 207, 436], [84, 212, 382, "wood"], [112, 320, 427]], 4],
    [[[101, 258, 479], [116, 238, 536], [105, 216, 586, "wood"], [94, 252, 527], [111, 195, 471, "fragile"], [90, 282, 418], [108, 335, 470]], 0],
  ],
  // Canal ferry: cargo landing, flooded steps, long mooring.
  [
    [[[102, 335, 544, "boat"], [108, 174, 570, "wood"], [111, 168, 553, "wood"], [94, 223, 571, "wood"], [101, 321, 531], [109, 216, 479], [85, 305, 442]], 4],
    [[[112, 265, 493], [98, 286, 550], [89, 258, 584, "flood"], [113, 236, 528], [99, 198, 477, "wood"], [117, 232, 423], [95, 336, 477]], 1],
    [[[103, 306, 533], [107, 196, 576, "wood"], [98, 186, 562, "wood"], [105, 361, 508, "beam"], [111, 217, 459], [91, 240, 438], [115, 322, 480]], 4],
  ],
  // Tideway roofs: alternate high banks and narrow wet landings.
  [
    [[[107, 252, 491], [89, 230, 537], [113, 290, 578, "flood"], [103, 197, 524, "wood"], [112, 269, 472], [96, 215, 419], [106, 314, 453]], 4],
    [[[105, 281, 508], [111, 190, 559, "wood"], [102, 205, 597, "flood"], [93, 187, 545, "wood"], [109, 259, 491], [115, 278, 439], [98, 328, 488]], 0],
    [[[108, 267, 541], [99, 232, 500], [94, 216, 444], [112, 321, 408, "breeze"], [115, 237, 458], [103, 184, 524], [88, 345, 565]], 1],
  ],
  // Lockworks: gates past the hydraulic stairs, a towpath over dark water.
  [
    [[[106, 274, 523], [99, 201, 568, "wood"], [111, 229, 589, "flood"], [103, 264, 536], [115, 192, 478], [91, 242, 419], [110, 306, 454]], 4],
    [[[111, 265, 493], [101, 340, 542], [0, 349, 542, "rope"], [0, 233, 542], [93, 192, 488, "wood"], [113, 218, 434], [103, 321, 477]], 4],
    [[[94, 327, 524, "boat"], [112, 201, 566, "wood"], [88, 168, 545, "wood"], [109, 277, 503], [97, 242, 447], [115, 234, 415], [106, 337, 462]], 3],
  ],
  // Dock kitten: dry moorings above the tidal reach of the freight piers.
  [
    [[[109, 307, 573, "boat"], [104, 181, 588, "wood"], [105, 196, 556, "wood"], [112, 241, 511], [92, 189, 452], [113, 279, 402], [98, 317, 457]], 3],
    [[[100, 337, 507, "kitten"], [112, 194, 551], [96, 219, 591, "wood"], [105, 278, 547], [115, 244, 492], [94, 213, 431], [107, 325, 476]], 4],
    [[[114, 280, 528, "cover"], [101, 224, 575], [104, 203, 537, "wood"], [109, 246, 476], [92, 334, 416, "breeze"], [111, 184, 475], [104, 330, 532]], 0],
  ],
  // Glasshouse: plant stands, vented rafters, and potting shelves.
  [
    [[[96, 279, 549], [104, 174, 497, "fragile"], [117, 250, 440], [96, 183, 389, "wood"], [112, 297, 441], [91, 188, 502, "fragile"], [106, 345, 557]], 2],
    [[[100, 267, 580], [114, 222, 536], [89, 191, 478, "fragile"], [114, 285, 433, "breeze"], [105, 217, 385, "wood"], [103, 190, 446], [97, 327, 496]], 1],
    [[[115, 284, 539, "cover"], [90, 183, 485, "wood"], [104, 338, 432, "beam"], [116, 215, 484], [102, 253, 534], [109, 175, 573, "fragile"], [101, 321, 523]], 3],
  ],
  // Ivy garden: sunken walls, chained water gate, a climb to the trellis.
  [
    [[[97, 266, 536], [85, 218, 580], [112, 242, 545, "cover"], [98, 183, 489], [117, 286, 429, "crow"], [94, 223, 397], [109, 326, 443]], 2],
    [[[110, 281, 497], [103, 315, 536], [0, 317, 536, "rope"], [0, 235, 536], [113, 192, 480], [98, 252, 416, "wood"], [91, 322, 467]], 4],
    [[[114, 256, 511], [93, 188, 568], [105, 260, 535], [111, 208, 480, "fragile"], [90, 295, 431, "cover"], [102, 226, 390], [109, 320, 441]], 0],
  ],
  // Seed lofts: awning edges, trellises, basket route over the pond.
  [
    [[[113, 274, 503], [103, 213, 441, "wood"], [112, 338, 391, "breeze"], [106, 183, 440], [93, 229, 496], [100, 224, 554], [111, 322, 517]], 3],
    [[[104, 325, 466, "basket"], [116, 179, 511, "wood"], [93, 201, 526, "wood"], [111, 224, 486, "wood"], [106, 289, 431], [105, 195, 379], [94, 330, 434]], 3],
    [[[106, 252, 482], [118, 191, 530], [91, 273, 578, "flood"], [103, 224, 530, "wood"], [112, 283, 473, "cover"], [98, 184, 425, "wood"], [101, 324, 479]], 4],
  ],
  // Nursery terraces: kitten is sheltered above the wet beds.
  [
    [[[98, 307, 503], [113, 193, 560], [102, 230, 585, "flood"], [94, 237, 530], [105, 204, 481], [113, 287, 425], [92, 317, 472]], 4],
    [[[104, 329, 520, "kitten"], [92, 231, 570], [115, 180, 523], [96, 256, 471], [107, 291, 410, "crow"], [109, 203, 453], [94, 339, 505]], 1],
    [[[105, 253, 551], [98, 183, 591], [110, 264, 543], [103, 227, 483], [115, 322, 428, "cover"], [101, 188, 464], [92, 326, 498]], 3],
  ],
  // Limestone pools: repeated descents, each ending at a high dry gallery.
  [
    [[[95, 271, 582], [116, 194, 597, "wood"], [106, 275, 572, "flood"], [91, 195, 511], [114, 258, 451], [101, 217, 394], [108, 317, 443]], 4],
    [[[115, 244, 489], [97, 233, 545], [108, 184, 597, "wood"], [91, 248, 581, "flood"], [112, 264, 520], [102, 181, 464], [106, 342, 410]], 0],
    [[[108, 264, 451, "cover"], [100, 217, 510], [112, 295, 566], [104, 186, 522, "fragile"], [93, 258, 466], [116, 208, 420], [97, 315, 475]], 4],
  ],
  // Quarry hoist: settling ledges, a second haul line, loose slate.
  [
    [[[105, 268, 532], [96, 190, 590, "wood"], [112, 228, 548], [104, 192, 491, "fragile"], [113, 283, 429], [90, 223, 471], [105, 315, 522]], 4],
    [[[112, 277, 575], [99, 330, 522], [0, 352, 522, "rope"], [0, 269, 522], [106, 198, 460], [116, 245, 399], [91, 322, 448]], 0],
    [[[107, 251, 500], [110, 212, 556], [97, 190, 594, "wood"], [109, 224, 542, "fragile"], [102, 276, 482], [113, 185, 438], [92, 345, 494]], 4],
  ],
  // Mica galleries: echo pool, keeper's crossing, terraced crystal faces.
  [
    [[[103, 273, 533], [95, 231, 589], [111, 268, 565, "flood"], [102, 190, 506], [106, 236, 440], [117, 219, 385], [99, 332, 430]], 0],
    [[[106, 262, 486], [114, 353, 543], [0, 354, 543, "guardian"], [0, 261, 543], [93, 214, 483], [114, 226, 422], [107, 320, 374]], 4],
    [[[112, 245, 429], [94, 198, 484], [106, 290, 542, "cover"], [113, 208, 592], [95, 213, 535, "wood"], [106, 271, 472], [110, 334, 435]], 1],
  ],
  // Clockworks: three exposed maintenance walks alternating with balconies.
  [
    [[[103, 283, 509], [113, 438, 451, "beam"], [98, 189, 395], [104, 278, 349], [111, 214, 400], [87, 224, 461], [114, 321, 509, "cover"]], 3],
    [[[117, 241, 562], [92, 193, 509], [109, 232, 447], [108, 482, 398, "beam"], [112, 201, 448], [98, 224, 503], [106, 327, 550]], 1],
    [[[104, 265, 501], [108, 182, 441, "wood"], [99, 257, 382], [116, 372, 333, "beam"], [104, 172, 386], [93, 227, 446], [110, 344, 487]], 4],
  ],
  // Lens walk: broad outside stairs, wind break under the rim, upper dome.
  [
    [[[107, 261, 472], [110, 181, 523], [95, 292, 559, "cover"], [115, 241, 502, "breeze"], [104, 189, 442, "fragile"], [91, 274, 381], [107, 332, 427]], 1],
    [[[109, 249, 479], [95, 220, 422, "wood"], [116, 393, 366, "beam"], [110, 190, 319], [94, 258, 368], [113, 239, 428, "breeze"], [99, 336, 479]], 4],
    [[[118, 271, 526], [104, 205, 468], [92, 219, 407, "fragile"], [108, 283, 348], [114, 220, 299, "breeze"], [105, 235, 355], [93, 341, 408]], 0],
  ],
  // Star chart annex: counterlit keeper, falling terraces, parapet of the dome.
  [
    [[[110, 264, 536], [99, 220, 486], [106, 231, 429, "wood"], [112, 437, 382, "beam"], [97, 194, 433], [113, 228, 491], [105, 351, 537]], 1],
    [[[105, 274, 487], [98, 351, 430], [0, 402, 430, "guardian"], [0, 228, 430], [114, 191, 373, "wood"], [92, 235, 316], [109, 344, 367]], 4],
    [[[111, 252, 417], [99, 228, 470], [115, 308, 521, "cover"], [102, 194, 465, "wood"], [109, 271, 408], [96, 210, 363, "breeze"], [106, 330, 418]], 0],
  ],
  // Old neighborhood: street clock, quiet attic ridge and last chimney row.
  [
    [[[106, 267, 576], [95, 208, 524], [112, 322, 477, "crow"], [102, 189, 422], [109, 262, 381], [94, 228, 439], [111, 330, 490]], 4],
    [[[97, 285, 544, "cover"], [113, 211, 586], [104, 183, 537], [108, 294, 483], [91, 228, 428], [117, 288, 390], [103, 342, 440]], 3],
    [[[108, 276, 487], [98, 344, 532], [0, 310, 532, "bell"], [0, 285, 532, "crow"], [115, 192, 480], [93, 250, 425], [106, 334, 477]], 4],
  ],
  // Homeward escort: low courtyards, tiled ridges and the last rise to the window.
  [
    [[[107, 284, 571], [94, 187, 514], [116, 253, 461], [103, 224, 401, "cover"], [112, 281, 449], [98, 205, 510], [112, 327, 561]], 2],
    [[[111, 336, 521, "kitten"], [101, 213, 567], [110, 264, 522], [93, 178, 462], [103, 285, 406, "cover"], [115, 198, 457], [105, 332, 516]], 1],
    [[[99, 245, 562], [108, 182, 514], [112, 279, 453], [103, 215, 407], [96, 292, 461, "cover"], [110, 203, 511], [101, 352, 559]], 4],
  ],
];

const approachGap = 104;

export function expandedEnd(index, originalEnd, finalWidth, route = passages[index]) {
  const passageLength = route.flatMap(([landings]) => landings)
    .reduce((length, [gap, width]) => length + gap + width, 0);
  return originalEnd + passageLength + approachGap + finalWidth;
}

function addFeature(stage, landings, index, feature, id, kitten) {
  const { x, y, w } = landings[index];
  const center = x + w / 2;
  const add = (type, options = {}) => stage.entities.push({ id: `${id}-${type}`, type, x: center, y, ...options });
  const cover = () => add("cover", { x: x + 24, w: 105, h: 68 });
  switch (feature) {
    case "cover":
      cover();
      break;
    case "crow":
      cover();
      add("crow", { range: 280, period: 5.3, duration: 1.4 });
      break;
    case "breeze":
      add("wind", { x, w, h: 135, force: index % 2 ? 300 : -345, duration: 1.6, period: 5.4 });
      break;
    case "beam":
      add("beam", { x: x + 27, w: w - 45, h: 72, duration: 1.9, period: 4.7 });
      break;
    case "fragile":
      add("fragile", { platformId: landings[index].id, duration: 1.65 });
      break;
    case "flood":
      add("flood", { x, y: y - 25, w, h: 95, duration: 1.7, period: 8.1 });
      break;
    case "train":
      cover();
      add("train", { x: x + 43, w: w - 57, length: 166, period: 9.2 });
      break;
    case "basket":
    case "boat": {
      const bank = landings[index + 3];
      const departure = x + w - 72;
      add(feature, {
        x: departure, y: feature === "basket" ? y - 60 : y + 6,
        w: feature === "basket" ? 102 : 138, range: bank.x + 45 - departure,
        period: feature === "basket" ? 9.7 : 10.1,
      });
      break;
    }
    case "kitten":
      Object.assign(kitten, { x: center, y, speed: 187 });
      cover();
      break;
    case "rope":
    case "bell":
    case "guardian": {
      const bank = landings[index - 1];
      const controls = `${id}-span`;
      landings[index].requires = controls;
      stage.exit.requires.push(controls);
      if (feature === "guardian") {
        const lit = `${id}-lit`;
        add("lantern", { x: bank.x + 82, controls: lit });
        add("guardian", { x: bank.x + bank.w - 83, requires: lit, controls });
      } else {
        add(feature, { x: bank.x + bank.w * 0.62, controls });
      }
      break;
    }
  }
}

function addOverlook(stage, landings, index) {
  const bank = landings[index];
  const neighbor = landings[index + 1];
  const ledges = [
    { x: bank.x + 28, y: bank.y - 85, w: 144 },
    { x: bank.x + bank.w - 85, y: bank.y - 151, w: 148 },
    { x: neighbor.x + 37, y: bank.y - 116, w: 155 },
  ];
  for (const ledge of ledges) {
    stage.platforms.push({ id: stage.platforms.length, type: "wood", optional: true, oneWay: true, ...ledge });
  }
  return ledges.at(-1);
}

export function extendStage(stage, index, material, route = passages[index]) {
  const originalPlatforms = stage.platforms.filter(({ optional }) => !optional);
  const finalBank = originalPlatforms.at(-1);
  const kitten = stage.entities.find(({ type }) => type === "kitten");
  let edge = finalBank.x + finalBank.w;

  for (const [chapter, [specs, overlook, checkpointOffset = 92]] of route.entries()) {
    const landings = specs.map(([gap, w, y, feature]) => {
      const x = edge + gap;
      edge = x + w;
      const type = ["bell", "rope", "guardian"].includes(feature) ? "bridge"
        : ["beam", "fragile", "wood"].includes(feature) ? "wood" : material;
      const platform = { id: stage.platforms.length, x, w, y, type };
      stage.platforms.push(platform);
      return platform;
    });
    const first = landings[0];
    stage.checkpoints.push({ x: first.x + checkpointOffset, y: first.y });
    for (const [slot, [, , , feature]] of specs.entries()) {
      if (feature) addFeature(stage, landings, slot, feature, `passage-${chapter + 1}-${slot + 1}`, kitten);
    }
    const ledge = addOverlook(stage, landings, overlook);
    if (chapter > 0) Object.assign(stage.memories[chapter], { x: ledge.x + 76, y: ledge.y - 46 });
  }

  const finalX = edge + approachGap;
  const shift = finalX - finalBank.x;
  stage.platforms.push({ ...finalBank, id: stage.platforms.length, x: finalX });
  stage.checkpoints.push({ x: finalX + 58, y: finalBank.y });
  stage.exit.x += shift;
  for (const entity of stage.entities) {
    if (entity.id === "window-lamp" || entity.type === "gate" && entity.requires === kitten?.id) {
      entity.x += shift;
    }
  }
  for (const interaction of stage.interactions) interaction.x += shift;
  stage.entities.sort((a, b) => a.x - b.x);
  return stage;
}
