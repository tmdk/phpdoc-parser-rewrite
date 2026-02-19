# diff-viewer

Usage:

```shell
composer install
npm install

wp core download --path=wordpress-x.y.z

# normalizes a few things that are inconsistent or not deterministic
jq -f normalize.jq docs.json > docs-normalized.json
jq -f normalize.jq other-docs.json > other-docs-normalized.json

./bin/generate-diff.mjs docs-normalized.json other-docs-normalized.json diff-data.json

php -d memory_limit=-1 bin/generate-source-map.php ./wordpress-x.y.z diff-data.json

python3 -m http.server 8080

# open http://localhost:8080/diff-viewer.html
```
