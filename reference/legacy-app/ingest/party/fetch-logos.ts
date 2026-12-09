/**
 * 정당 로고 내려받기 (위키미디어 공용)
 *
 *   npm run ingest:logos
 *
 * - LOGOS에 고른 파일을 public/party-logos/{slug}.{확장자}로 저장하고
 *   출처·라이선스·작성자를 data/party/logos.json에 남긴다(CC BY-SA 파일은 저작자 표시 의무, /credits 화면에서 보여 준다).
 * - 정당마다 한 파일만 쓴다. 로고가 바뀐 정당은 수집 범위(20~22대) 안에서 쓰인 것, 여럿이면 가장 최근 것을 골랐다.
 * - 로고가 없는 정당(공용에 파일이 없음)은 화면에서 정당 이름 글자로 대신한다.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** 정당 key → [파일 경로용 slug, 위키미디어 공용 파일 이름] */
export const LOGOS: Record<string, [string, string]> = {
  더불어민주당: ["democratic", "2024 Logo of the Democratic Party of Korea.svg"],
  미래통합당: ["united-future", "Logo of the United Future Party.svg"],
  국민의힘: ["people-power", "Logo of People Power Party of Korea.svg"],
  새누리당: ["saenuri", "Logo of the Saenuri Party.svg"],
  자유한국당: ["liberty-korea", "Logo of the Liberty Korea Party.svg"],
  국민의당2016: ["peoples-2016", "Logo of People Party (South Korea).svg"],
  국민의당2020: ["peoples-2020", "Logo of People Party of Korea (2020).svg"],
  바른정당: ["bareun", "Bareun Party logo.svg"],
  바른미래당: ["bareunmirae", "Righteous Future Party Logo.svg"],
  민생당: ["minsaeng", "Logo of the Minsaeng Party.svg"],
  미래한국당: ["future-korea", "Logo of the Future Korea Party.svg"],
  // 공용의 '민주평화당 로고.svg'는 2020년에 생긴 동명의 다른 정당 것이다
  민주평화당: ["democracy-peace", "KPDP.png"],
  정의당: ["justice", "Jeongeuidang logo.svg"],
  녹색정의당: ["green-justice", "Green Justice Party logo.svg"],
  조국혁신당: ["rebuilding-korea", "조국혁신당 로고.svg"],
  더불어민주연합: ["democratic-alliance", "더불어민주연합 로고.svg"],
  국민의미래: ["people-future", "Logo of People Future Party.svg"],
  더불어시민당: ["platform", "Logo of the Platform Party.svg"],
  개혁신당: ["reform", "Logo of the New Reform Party (South Korea).svg"],
  새로운보수당: ["new-conservative", "Logo of New conservative party.svg"],
  대안신당: ["new-alternatives", "Logo of New Alternatives (South Korea).png"],
  새로운미래: ["new-future", "Logo of the New Future Party (South Korea).svg"],
  열린민주당: ["open-democratic", "Logo of Open Democratic Party Korea.svg"],
  진보당2017: ["progressive", "진보당 (2017년) 로고.svg"],
  민중당2017: ["minjung", "민중당 (2017년) 로고.svg"],
  대한애국당: ["korean-patriots", "Logo of the Korean Patriots Party.svg"],
  우리공화당2017: ["our-republican-2017", "Logo of Our Republican Party.png"],
  우리공화당2020: ["our-republican-2020", "Our Republican Party.svg"],
  사회민주당2024: ["social-democratic", "Logo of the Social Democratic Party (South Korea, 2024).svg"],
  새진보연합: ["new-progressive-alliance", "새진보연합 로고.svg"],
  기본소득당: ["basic-income", "Logo of the Basic Income Party (2020).svg"],
  기독자유통일당: ["christian-liberal-unification", "기독자유통일당.svg"],
  친박신당: ["pro-park", "친박신당.svg"],
  자유통일당2022: ["liberty-unification", "자유통일당 로고.svg"],
  "미래를향한전진4.0": ["forward-future", "미래를향한전진당로고300.png"],
};

const UA = "viewpoint-ingest/0.1 (open data project)";
const strip = (s?: string) => (s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** 공용 업로드 서버는 빠르게 받으면 429를 준다. Retry-After를 따르며 다시 시도한다. */
async function download(url: string): Promise<Buffer> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status !== 429 && res.status < 500) throw new Error(`${url}: HTTP ${res.status}`);
    const wait = (Number(res.headers.get("retry-after")) || 5 * 2 ** attempt) * 1000;
    console.log(`  … HTTP ${res.status}, ${wait / 1000}초 뒤 다시 시도`);
    await new Promise((r) => setTimeout(r, wait));
  }
  throw new Error(`${url}: 여러 번 시도했지만 실패`);
}

type Info = {
  url: string;
  descriptionurl: string;
  mime: string;
  extmetadata: Record<string, { value: string }>;
};

async function main() {
  const titles = Object.values(LOGOS).map(([, f]) => `File:${f}`);
  const info = new Map<string, Info>();
  for (let i = 0; i < titles.length; i += 40) {
    const qs = new URLSearchParams({
      action: "query",
      format: "json",
      prop: "imageinfo",
      iiprop: "url|mime|extmetadata",
      iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist",
      titles: titles.slice(i, i + 40).join("|"),
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${qs}`, { headers: { "User-Agent": UA } });
    const d = (await res.json()) as {
      query: { normalized?: { from: string; to: string }[]; pages: Record<string, { title: string; imageinfo?: Info[] }> };
    };
    const back = new Map((d.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(d.query.pages)) if (p.imageinfo?.[0]) info.set(back.get(p.title) ?? p.title, p.imageinfo[0]);
  }

  const outDir = path.join(process.cwd(), "public/party-logos");
  await mkdir(outDir, { recursive: true });
  const manifest: Record<string, unknown> = {};
  for (const [key, [slug, file]] of Object.entries(LOGOS)) {
    const ii = info.get(`File:${file}`);
    if (!ii) {
      console.warn(`! ${key}: 공용에서 ${file}을 찾지 못함`);
      continue;
    }
    const ext = ii.mime === "image/svg+xml" ? "svg" : ii.mime === "image/png" ? "png" : "jpg";
    // 이미 받은 파일은 건너뛴다(다시 받으려면 파일을 지운다)
    const target = path.join(outDir, `${slug}.${ext}`);
    const cached = existsSync(target);
    if (!cached) await writeFile(target, await download(ii.url));
    const md = ii.extmetadata;
    manifest[key] = {
      logo: `/party-logos/${slug}.${ext}`,
      file,
      source: ii.descriptionurl,
      license: strip(md.LicenseShortName?.value),
      licenseUrl: strip(md.LicenseUrl?.value) || null,
      artist: strip(md.Artist?.value) || null,
    };
    console.log(`✓ ${key} → ${slug}.${ext} (${strip(md.LicenseShortName?.value)})`);
    if (!cached) await new Promise((r) => setTimeout(r, 1500));
  }
  await writeFile(
    path.join(process.cwd(), "data/party/logos.json"),
    JSON.stringify({ _comment: "npm run ingest:logos가 만든다. 출처: 위키미디어 공용", logos: manifest }, null, 2) + "\n",
  );
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
