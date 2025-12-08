---
sidebar_position: 1
---

# 시작하기

Neo4j 애플리케이션 개발을 위한 환경 설정 가이드

## 1. Neo4j 설치

### Docker를 이용한 설치 (권장)

```bash
# Neo4j 컨테이너 실행
docker run -d \
  --name neo4j \
  -p 7474:7474 \
  -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/password \
  -e NEO4J_PLUGINS='["apoc", "graph-data-science"]' \
  -v neo4j_data:/data \
  neo4j:5-enterprise
```

### 연결 확인

```bash
# Neo4j Browser 접속
open http://localhost:7474

# 또는 cypher-shell
docker exec -it neo4j cypher-shell -u neo4j -p password
```

## 2. Python 환경 설정

### 필수 패키지 설치

```bash
pip install neo4j pandas python-dotenv fastapi uvicorn
```

### 연결 테스트

```python
from neo4j import GraphDatabase

URI = "bolt://localhost:7687"
AUTH = ("neo4j", "password")

with GraphDatabase.driver(URI, auth=AUTH) as driver:
    driver.verify_connectivity()
    print("연결 성공!")
```

## 3. 프로젝트 구조

```
my-neo4j-app/
├── app/
│   ├── __init__.py
│   ├── main.py           # FastAPI 엔트리포인트
│   ├── database.py       # Neo4j 연결 관리
│   ├── models/           # Pydantic 모델
│   ├── routes/           # API 라우트
│   └── services/         # 비즈니스 로직
├── cypher/
│   └── queries.cypher    # Cypher 쿼리 모음
├── tests/
├── .env
├── requirements.txt
└── docker-compose.yml
```

## 4. 기본 연결 클래스

```python
# app/database.py
from neo4j import GraphDatabase
from contextlib import contextmanager

class Neo4jConnection:
    def __init__(self, uri, user, password):
        self._driver = GraphDatabase.driver(uri, auth=(user, password))

    def close(self):
        self._driver.close()

    @contextmanager
    def session(self, database="neo4j"):
        session = self._driver.session(database=database)
        try:
            yield session
        finally:
            session.close()

    def query(self, cypher, params=None):
        with self.session() as session:
            result = session.run(cypher, params or {})
            return [record.data() for record in result]

    def execute(self, cypher, params=None):
        with self.session() as session:
            session.run(cypher, params or {})
```

## 5. FastAPI 통합

```python
# app/main.py
from fastapi import FastAPI, Depends
from app.database import Neo4jConnection
import os

app = FastAPI(title="Neo4j Application")

def get_db():
    db = Neo4jConnection(
        os.getenv("NEO4J_URI"),
        os.getenv("NEO4J_USER"),
        os.getenv("NEO4J_PASSWORD")
    )
    try:
        yield db
    finally:
        db.close()

@app.get("/health")
def health_check(db: Neo4jConnection = Depends(get_db)):
    result = db.query("RETURN 1 AS status")
    return {"status": "healthy", "neo4j": result[0]}
```

## 6. 다음 단계

1. [애플리케이션 개요](../applications/overview)에서 구현할 프로젝트 선택
2. 데이터 모델 설계 및 스키마 생성
3. 핵심 Cypher 쿼리 개발
4. API 엔드포인트 구현
5. 테스트 및 최적화

## 유용한 리소스

- [Neo4j 공식 문서](https://neo4j.com/docs/)
- [Cypher 매뉴얼](https://neo4j.com/docs/cypher-manual/)
- [Python Driver 가이드](https://neo4j.com/docs/python-manual/)
- [Graph Data Science 라이브러리](https://neo4j.com/docs/graph-data-science/)
