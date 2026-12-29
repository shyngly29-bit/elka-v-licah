#!/bin/sh
# Собирает сайт в dist/ и публикует в ветку gh-pages. Только сборка: sh publish-site.sh --build
set -e
cd "$(dirname "$0")"
D=dist
mkdir -p "$D"
cp -r public/. "$D"/
rm -f "$D"/screen.html
for f in screen guest pult; do
  o=$f; [ $f = screen ] && o=index
  sed -e 's#url(/fonts/#url(fonts/#g' -e 's#src="/guest.js"#src="guest.js"#' -e 's#<meta charset="utf-8">#<meta charset="utf-8"><script src="net.js"></script>#' public/$f.html > "$D"/$o.html
done
[ "$1" = --build ] && exit 0
P=$(mktemp -d); cp -r "$D"/. "$P"/; D=$P; touch "$D"/.nojekyll
URL=$(git remote get-url origin); N=$(git config user.name); M=$(git config user.email)
cd "$D"
git init -q -b gh-pages
git config user.name "$N"; git config user.email "$M"
git add -A
git commit -q -m "Демо-страница" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git push -q -f "$URL" gh-pages
