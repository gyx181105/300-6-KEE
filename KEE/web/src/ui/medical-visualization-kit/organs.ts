// Front projection, patient's right on the viewer's left. Coordinates are
// fixed organ shapes and leader lines, never patient-specific lesion points.
export const organs = {
  brain: ["脑", "Brain", 166, 39, 39, "M180 28C172 14 149 26 153 44Q150 54 161 56Q172 61 180 54Q190 61 199 56Q211 53 207 42C211 26 189 14 180 28ZM180 28V54"],
  thyroid: ["甲状腺", "Thyroid", 190, 105, 99, "M178 103Q166 88 168 106Q170 120 178 109H182Q190 120 192 106Q194 88 182 103Z"],
  rightLung: ["右肺", "R lung", 138, 172, 163, "M170 147C168 116 149 134 137 155Q119 188 126 217Q142 207 157 211C174 211 171 179 170 147ZM131 171L169 190M128 190L165 187"],
  leftLung: ["左肺", "L lung", 223, 166, 151, "M190 146C191 120 207 131 220 151Q240 178 235 216L214 210C216 199 221 186 199 176Q189 170 190 146ZM209 184L232 171"],
  heart: ["心脏", "Heart", 197, 200, 193, "M185 179L184 166L191 165L192 178C210 172 220 195 207 218Q198 222 172 202C160 190 175 173 185 179Z"],
  liver: ["肝脏", "Liver", 136, 241, 233, "M127 262Q121 234 139 225Q155 217 196 229Q197 241 172 249Q149 260 127 262ZM170 225L172 249"],
  gallbladder: ["胆囊", "Gallbladder", 152, 262, 269, "M159 250Q145 253 146 265Q154 275 159 250Z"],
  stomach: ["胃", "Stomach", 205, 251, 230, "M199 221L204 232Q226 225 221 250Q214 275 183 261L176 268L171 264Q177 250 192 252Q205 249 195 224Z"],
  spleen: ["脾脏", "Spleen", 231, 248, 267, "M224 232Q240 220 237 248Q235 262 224 259Q218 256 224 232Z"],
  pancreas: ["胰腺", "Pancreas", 170, 276, 302, "M166 271Q186 272 215 264Q220 269 204 275L180 281Q170 292 163 284Q159 276 166 271Z"],
  rightKidney: ["右肾", "R kidney", 139, 303, 339, "M150 290C168 271 133 264 128 294Q123 321 146 319Q163 311 150 300Q143 297 150 290Z"],
  leftKidney: ["左肾", "L kidney", 223, 299, 306, "M211 288C197 275 229 257 234 286Q239 315 216 313Q199 306 211 296Q218 293 211 288Z"],
  colon: ["结肠", "Colon", 225, 339, 346, "M131 365L130 334Q132 320 146 323Q177 333 209 319Q232 311 232 333L230 361Q226 373 204 373Q187 372 189 381L177 381Q173 362 196 360Q218 362 218 351V334Q180 348 144 337V365Z"],
  bladder: ["膀胱", "Bladder", 177, 399, 401, "M179 413Q159 411 162 395Q164 385 180 387Q197 385 198 398Q198 412 183 413L183 419H179Z"],
} as const;

export type OrganId = keyof typeof organs;
const aliases: Record<OrganId, string[]> = {
  brain: ["脑部", "大脑"], thyroid: ["甲状腺体"], heart: ["心"],
  rightLung: ["右侧肺", "右肺上叶", "右肺中叶", "右肺下叶", "right lung"],
  leftLung: ["左侧肺", "左肺上叶", "左肺下叶", "left lung"],
  liver: ["肝", "肝左叶", "肝右叶"], gallbladder: ["gall bladder"],
  stomach: ["胃部"], pancreas: ["胰"], spleen: ["脾"],
  rightKidney: ["右肾脏", "右侧肾", "right kidney"], leftKidney: ["左肾脏", "左侧肾", "left kidney"],
  colon: ["升结肠", "横结肠", "降结肠", "乙状结肠"], bladder: ["urinary bladder"],
};
export const organIds = Object.keys(organs) as OrganId[];
const lookup = new Map<string, OrganId>();
for (const id of organIds) {
  const [zh, en] = organs[id];
  for (const alias of [zh, en, ...aliases[id]]) lookup.set(alias.toLowerCase(), id);
}

// No substring matches (e.g. 肝门淋巴结 is not 肝). Never promote an
// unspecified or bilateral entry to a unilateral one.
export function resolveOrgan(name: string, site: string): OrganId | undefined {
  const id = lookup.get(name.toLowerCase().trim());
  if (!id) return;
  if (id === "leftLung" || id === "rightLung" || id === "leftKidney" || id === "rightKidney") {
    if (/双侧|双肺|双肾|bilateral|both sides|侧别不明|侧别未明/i.test(site)) return;
    if (id.startsWith("left") ? /右|\bright\b/i.test(site) : /左|\bleft\b/i.test(site)) return;
    if (id.endsWith("Lung") ? /肾|kidney/i.test(site) : /肺|lung/i.test(site)) return;
  }
  if ((name === "肝左叶" && /右叶/.test(site)) || (name === "肝右叶" && /左叶/.test(site))) return;
  return id;
}
