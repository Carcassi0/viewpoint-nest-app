# 파일럿 위원회 Wordfish / Wordshoal 추정 (docs/wordfish-plan.md 4.1)
#   cd research/wordfish && Rscript 06_fit.R
# 입력: data/speech/pilot/*/{variant}_dtm.csv, _docs.csv (05_docs.py)
# 출력: 같은 폴더의 {variant}_theta.csv, A_all_words.csv
# 방향: 부호는 원래 임의다. 더불어민주당 의원 평균이 + 쪽이 되게 뒤집는다(표결 지도와 같은 약속, 해석 아님).
suppressPackageStartupMessages({ library(quanteda); library(quanteda.textmodels); library(wordshoal); library(Matrix) })
set.seed(20261206)
MIN_DOCFREQ <- 3; MIN_TERMFREQ <- 10  # config.py와 같게

load_dfm <- function(dir, v) {
  t <- read.csv(file.path(dir, paste0(v, "_dtm.csv")), stringsAsFactors = FALSE)
  d <- read.csv(file.path(dir, paste0(v, "_docs.csv")), stringsAsFactors = FALSE, colClasses = "character")
  for (k in c("n_tok", "n_utt", "sub_share")) d[[k]] <- as.numeric(d[[k]])
  t <- t[t$doc %in% d$doc, ]
  words <- sort(unique(t$word))
  m <- sparseMatrix(i = match(t$doc, d$doc), j = match(t$word, words), x = t$n,
                    dims = c(nrow(d), length(words)), dimnames = list(d$doc, words))
  x <- as.dfm(m)
  docvars(x) <- d
  dfm_trim(x, min_docfreq = MIN_DOCFREQ, min_termfreq = MIN_TERMFREQ)
}

orient <- function(theta, party) {
  s <- mean(theta[party == "더불어민주당"]) - mean(theta[party != "더불어민주당"])
  if (is.na(s) || s >= 0) 1 else -1
}

for (dir in list.dirs("../../data/speech/pilot", recursive = FALSE)) {
  cat("==", basename(dir), "\n")
  for (v in c("A_all", "A_full", "A_odd", "A_even")) {
    x <- load_dfm(dir, v)
    x <- x[rowSums(x) > 0, ]
    fit <- textmodel_wordfish(x, dir = c(1, 2))
    sg <- orient(fit$theta, docvars(x, "party_key"))
    out <- data.frame(mona_cd = docvars(x, "mona_cd"), party_key = docvars(x, "party_key"),
                      theta = sg * fit$theta, se = fit$se.theta, n_tok = docvars(x, "n_tok"),
                      sub_share = docvars(x, "sub_share"))
    write.csv(out, file.path(dir, paste0(v, "_theta.csv")), row.names = FALSE)
    if (v == "A_all") {
      w <- data.frame(word = fit$features, beta = sg * fit$beta, psi = fit$psi)
      write.csv(w, file.path(dir, "A_all_words.csv"), row.names = FALSE)
    }
    cat(sprintf("  %-6s 문서 %d, 단어 %d\n", v, ndoc(x), nfeat(x)))
  }
  x <- load_dfm(dir, "B_meet")
  x <- x[rowSums(x) > 0, ]
  fit <- textmodel_wordshoal(x, groups = docvars(x, "meeting_id"), authors = docvars(x, "mona_cd"))
  au <- data.frame(mona_cd = levels(as.factor(fit$authors)), theta = fit$theta, se = fit$se.theta)
  party <- tapply(docvars(x, "party_key"), docvars(x, "mona_cd"), function(p) names(sort(table(p), decreasing = TRUE))[1])
  au$party_key <- party[au$mona_cd]
  sg <- orient(au$theta, au$party_key)
  au$theta <- sg * au$theta
  write.csv(au, file.path(dir, "B_meet_theta.csv"), row.names = FALSE)
  # 회의별 적재값: 이 회의의 1단계 축이 공통 축과 얼마나 같은 방향인지(0에 가까우면 공통 축과 무관한 회의)
  dg <- data.frame(meeting_id = levels(as.factor(fit$groups)), beta = sg * fit$beta, alpha = fit$alpha)
  write.csv(dg, file.path(dir, "B_meet_debates.csv"), row.names = FALSE)
  cat(sprintf("  B_meet 회의 %d, 의원 %d, 단어 %d\n", length(unique(docvars(x, "meeting_id"))), nrow(au), nfeat(x)))
}
