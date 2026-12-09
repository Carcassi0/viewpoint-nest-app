import { callPage } from "./lib/assembly-api";
async function main() {
  const r = await callPage("ALLNAMEMBER", { NAAS_NM: "안철수" }, 1, 10);
  console.log("total", r.total);
  for (const x of r.rows) console.log(JSON.stringify({ NAAS_CD: x.NAAS_CD, NAAS_NM: x.NAAS_NM, PLPT_NM: x.PLPT_NM, ELECD_NM: x.ELECD_NM, GTELT_ERACO: x.GTELT_ERACO, NAAS_PIC: x.NAAS_PIC }));
  const all = await callPage("ALLNAMEMBER", {}, 1, 1);
  console.log("all total", all.total);
}
main();
