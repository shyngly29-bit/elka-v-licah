#!/bin/sh
# Публикует открытую демо-страницу (без сервера и без фото гостей) в ветку gh-pages.
set -e
cd "$(dirname "$0")"
D=$(mktemp -d)
cp -r public/vendor public/fonts public/screen.js public/demo.js "$D"/
cp public/screen.html "$D"/index.html
touch "$D"/.nojekyll
URL=$(git remote get-url origin); N=$(git config user.name); M=$(git config user.email)
cd "$D"
git init -q -b gh-pages
git config user.name "$N"; git config user.email "$M"
git add -A
git commit -q -m "Демо-страница" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git push -q -f "$URL" gh-pages
