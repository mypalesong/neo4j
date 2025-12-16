#!/bin/bash
# Neo4j Guide 브랜치 설정 스크립트
# 사용법: ./setup-branches.sh

set -e

echo "=== Neo4j Guide 브랜치 설정 ==="

# 현재 브랜치 저장
CURRENT_BRANCH=$(git branch --show-current)

# 1. guide 브랜치 생성 (소스코드)
echo ""
echo "1. guide 브랜치 생성 (소스코드)..."
git checkout --orphan guide
git reset
git add notebooks/ requirements.txt
git commit -m "Add Neo4j learning guide source code

- Jupyter notebooks for beginner, intermediate, and advanced topics
- Python requirements file"

# 2. guide-pages 브랜치 생성 (빌드된 HTML)
echo ""
echo "2. guide-pages 브랜치 생성 (GitHub Pages용)..."
git checkout --orphan guide-pages
git reset
cp web/index.html .
git add index.html
git commit -m "Add built HTML for GitHub Pages

Static HTML page for Neo4j learning guide"

# 3. 브랜치 push
echo ""
echo "3. 브랜치 push..."
git push -u origin guide
git push -u origin guide-pages

# 4. 원래 브랜치로 복귀
echo ""
echo "4. 원래 브랜치로 복귀..."
rm index.html
git checkout "$CURRENT_BRANCH"

echo ""
echo "=== 완료! ==="
echo ""
echo "GitHub Pages 설정:"
echo "1. Repository Settings → Pages로 이동"
echo "2. Source: Deploy from a branch"
echo "3. Branch: guide-pages / (root)"
echo "4. Save"
echo ""
echo "GitHub Pages URL: https://<username>.github.io/neo4j/"
