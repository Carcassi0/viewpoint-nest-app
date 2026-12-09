# W-NOMINATE 대수별 추정
#   Rscript run.R 22            # base, boycott_nay, lop05 (1차원, 화면용) + base_2d (2차원, 방법론 비교용)
#   Rscript run.R 22 base
# 입력: .cache/{age}/votes.csv, members.csv (export.ts)
# 출력: ../../data/nominate/{age}/{variant}/legislators.csv, rollcalls.csv, fit.json
#
# 코드: 찬성=1, 반대=6, 기권·불참·집단 불참=9(결측), 그 표결 때 의원이 아님=0
# 변형: boycott_nay = 집단 불참을 반대(6)로, lop05 = 소수 의견 5% 미만 표결 제외, _2d로 끝나면 2차원
# 화면 기본은 1차원. 2차원·집단 불참=반대는 고를 때만 쓴다(boycott_nay_2d 포함, docs/plan-v2.md 4.4)
#   Rscript run.R 22 boycott_nay_2d   # 2차원 + 집단 불참=반대
# 방향: 축의 부호는 원래 임의다. polarity.json의 대수별 기준 의원이 양(+)이 되게 뒤집는다(해석 아님).

suppressPackageStartupMessages({ library(wnominate); library(jsonlite) })
set.seed(20261205)

args <- commandArgs(trailingOnly = TRUE)
age <- args[1]
variants <- if (length(args) > 1) args[-1] else c("base", "boycott_nay", "lop05", "base_2d")
TRIALS <- as.integer(Sys.getenv("NOMINATE_TRIALS", "10"))

votes <- read.csv(file.path(".cache", age, "votes.csv"), colClasses = c("character", "integer", "character", "integer"))
members <- read.csv(file.path(".cache", age, "members.csv"), colClasses = "character")
pol_path <- "polarity.json"
polarity <- if (file.exists(pol_path)) fromJSON(pol_path) else list()

build_matrix <- function(boycott_nay) {
  ids <- sort(unique(votes$mona_cd))
  rcs <- sort(unique(votes$roll_call_id))
  m <- matrix(0L, nrow = length(ids), ncol = length(rcs), dimnames = list(ids, as.character(rcs)))
  code <- ifelse(votes$choice == "yea", 1L, ifelse(votes$choice == "nay", 6L, 9L))
  if (boycott_nay) code[votes$boycott == 1L & votes$choice == "absent"] <- 6L
  m[cbind(match(votes$mona_cd, ids), match(votes$roll_call_id, rcs))] <- code
  m
}

run_variant <- function(variant) {
  dims <- if (grepl("_2d$", variant)) 2L else 1L
  kind <- sub("_2d$", "", variant)
  mat <- build_matrix(kind == "boycott_nay")
  lop <- if (kind == "lop05") 0.05 else 0.025
  rc <- rollcall(mat, yea = 1, nay = 6, missing = 9, notInLegis = 0,
                 legis.names = rownames(mat), vote.names = colnames(mat),
                 legis.data = data.frame(mona_cd = rownames(mat), stringsAsFactors = FALSE))
  ref <- polarity[[age]]
  pol <- if (!is.null(ref)) c(ref$dim1, ref$dim2) else c(rownames(mat)[1], rownames(mat)[2])
  pol_idx <- match(pol, rownames(mat))[seq_len(dims)]
  res <- wnominate(rc, dims = dims, minvotes = 20, lop = lop, polarity = pol_idx, trials = TRIALS, verbose = FALSE)
  col <- function(df, name) if (name %in% names(df)) df[[name]] else rep(NA_real_, nrow(df))

  leg <- res$legislators
  if (!"coord2D" %in% names(leg)) leg$coord2D <- NA_real_
  leg$mona_cd <- rownames(mat)
  # 유효 표 수(찬·반)
  leg$n_votes <- rowSums(mat == 1L | mat == 6L)
  rcd <- res$rollcalls
  if (!"midpoint2D" %in% names(rcd)) { rcd$midpoint2D <- 0; rcd$spread2D <- 0 }
  rcd$roll_call_id <- as.integer(colnames(mat))

  # 기준 의원 정하기(처음 한 번, base에서): 1차원은 의석이 가장 많은 정당의 중앙값이 +,
  # 그 정당에서 유효 표가 가장 많은 의원을 기준으로 삼는다. 2차원은 |좌표|가 가장 큰 의원(유효 표 중앙값 이상)이 +.
  if (is.null(ref)) {
    if (variant != "base_2d") stop("polarity.json에 기준 의원이 없습니다. base_2d를 먼저 돌리세요.")
    party <- members$party[match(leg$mona_cd, members$mona_cd)]
    top <- names(sort(table(party[party != "무소속"]), decreasing = TRUE))[1]
    inparty <- which(party == top & !is.na(leg$coord1D))
    s1 <- sign(median(leg$coord1D[inparty]))
    cand <- inparty[leg$coord1D[inparty] * s1 > 0]
    r1 <- cand[order(-leg$n_votes[cand], leg$mona_cd[cand])][1]
    ok <- which(!is.na(leg$coord2D) & leg$n_votes >= median(leg$n_votes))
    r2 <- ok[which.max(abs(leg$coord2D[ok]))]
    ref <- list(dim1 = leg$mona_cd[r1], dim2 = leg$mona_cd[r2],
                rule = sprintf("1차원: 마지막 소속 기준 최다 의석 정당(%s) 중앙값 쪽이 +, 그 정당의 최다 유효표 의원. 2차원: |좌표| 최대 의원", top))
    polarity[[age]] <<- ref
    write_json(polarity, pol_path, auto_unbox = TRUE, pretty = TRUE)
  }
  for (d in seq_len(dims)) {
    r <- match(ref[[paste0("dim", d)]], leg$mona_cd)
    if (!is.na(leg[r, paste0("coord", d, "D")]) && leg[r, paste0("coord", d, "D")] < 0) {
      leg[[paste0("coord", d, "D")]] <- -leg[[paste0("coord", d, "D")]]
      rcd[[paste0("midpoint", d, "D")]] <- -rcd[[paste0("midpoint", d, "D")]]
      rcd[[paste0("spread", d, "D")]] <- -rcd[[paste0("spread", d, "D")]]
    }
  }

  out <- file.path("..", "..", "data", "nominate", age, variant)
  dir.create(out, recursive = TRUE, showWarnings = FALSE)
  se <- function(col) if (col %in% names(leg)) round(leg[[col]], 4) else NA
  write.csv(data.frame(mona_cd = leg$mona_cd, dim1 = round(leg$coord1D, 4), dim2 = round(leg$coord2D, 4),
                       se1 = se("se1D"), se2 = if (dims == 2) se("se2D") else NA, n_votes = leg$n_votes,
                       gmp = round(leg$GMP, 4), cc = round(leg$CC, 4)),
            file.path(out, "legislators.csv"), row.names = FALSE, na = "")
  write.csv(data.frame(roll_call_id = rcd$roll_call_id,
                       midpoint1 = round(rcd$midpoint1D, 4), spread1 = round(rcd$spread1D, 4),
                       midpoint2 = round(rcd$midpoint2D, 4), spread2 = round(rcd$spread2D, 4),
                       pre = round(rcd$PRE, 4), correct_yea = rcd$correctYea, wrong_yea = rcd$wrongYea,
                       wrong_nay = rcd$wrongNay, correct_nay = rcd$correctNay),
            file.path(out, "rollcalls.csv"), row.names = FALSE, na = "")
  # 표결 행렬(유효 표결·의원만, 찬=1 반=-1 결측=0) 상관행렬의 고윳값: 차원 수 판단 보조
  used_rc <- !is.na(rcd$midpoint1D)
  used_leg <- !is.na(leg$coord1D)
  x <- mat[used_leg, used_rc]
  x <- ifelse(x == 1L, 1, ifelse(x == 6L, -1, 0))
  ev <- head(eigen(cor(t(x)), symmetric = TRUE, only.values = TRUE)$values, 10)
  fit <- list(
    age = as.integer(age), variant = variant, dims = dims, lop = lop, minvotes = 20, trials = TRIALS,
    weights = res$weights, polarity = ref,
    legislators = sum(used_leg), rollcalls_total = ncol(mat), rollcalls_used = sum(used_rc),
    correctclass = unname(res$fits[grep("^correctclass", names(res$fits))]),
    apre = unname(res$fits[grep("^apre", names(res$fits))]),
    gmp = unname(res$fits[grep("^gmp", names(res$fits))]),
    eigenvalues = round(ev, 3),
    generated_at = format(Sys.time(), "%Y-%m-%dT%H:%M:%S%z")
  )
  write_json(fit, file.path(out, "fit.json"), auto_unbox = TRUE, pretty = TRUE, digits = 6)
  cat(sprintf("[%s대 %s] 의원 %d · 표결 %d/%d · 정분류 %s%% · APRE %s · 고윳값 %s\n",
              age, variant, sum(used_leg), sum(used_rc), ncol(mat),
              paste(round(fit$correctclass, 1), collapse = "/"), paste(round(fit$apre, 3), collapse = "/"),
              paste(round(ev[1:4], 1), collapse = " ")))
}

for (v in variants) run_variant(v)
