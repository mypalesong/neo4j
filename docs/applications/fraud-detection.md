---
sidebar_position: 4
---

# 사기 탐지 시스템

Neo4j 기반 금융 사기 탐지 시스템 기획서

## 1. 개요

### 1.1 프로젝트 목적
금융 거래 데이터를 그래프로 모델링하여 사기 패턴을 실시간으로 탐지. 순환 거래, 공모 사기, 계정 탈취 등 관계 기반 사기를 효과적으로 식별.

### 1.2 비즈니스 목표
- 사기 탐지율 95% 이상
- 오탐률(False Positive) 5% 이하
- 실시간 탐지 (< 1초)
- 연간 사기 손실 50% 감소

### 1.3 탐지 대상 사기 유형

| 사기 유형 | 설명 | 그래프 패턴 |
|----------|------|------------|
| 자금세탁 | 불법 자금 세탁 | 순환 거래, 레이어링 |
| 계정 탈취 | 타인 계정 무단 사용 | 비정상 IP, 기기 공유 |
| 공모 사기 | 다수 계정 협력 사기 | 밀집 연결, 클러스터 |
| 신원 도용 | 가짜 신원으로 계정 생성 | 공유 속성 |
| 먼저 사기 | 신뢰 구축 후 대규모 사기 | 행동 패턴 변화 |

## 2. 기능 요구사항

### 2.1 실시간 탐지

| 기능 | 설명 | SLA |
|------|------|-----|
| 거래 스코어링 | 거래별 위험 점수 계산 | < 100ms |
| 패턴 매칭 | 알려진 사기 패턴 탐지 | < 500ms |
| 알림 생성 | 고위험 거래 알림 | < 1초 |
| 자동 차단 | 극고위험 거래 자동 차단 | < 100ms |

### 2.2 배치 분석

| 기능 | 설명 | 주기 |
|------|------|------|
| 네트워크 분석 | 전체 그래프 커뮤니티 분석 | 일간 |
| 이상 탐지 | 통계적 이상치 탐지 | 시간별 |
| 모델 학습 | ML 모델 재학습 | 주간 |
| 리포팅 | 사기 통계 리포트 | 일간/월간 |

## 3. 데이터 모델

### 3.1 노드 정의

```cypher
// 계정
(:Account {
  id: STRING,
  type: STRING,           // 'Personal', 'Business', 'Merchant'
  status: STRING,         // 'Active', 'Suspended', 'Closed'
  riskScore: FLOAT,       // 0.0 ~ 1.0
  kycLevel: STRING,       // 'Basic', 'Verified', 'Premium'
  createdAt: DATETIME,
  lastActivityAt: DATETIME
})

// 고객
(:Customer {
  id: STRING,
  name: STRING,
  idNumber: STRING,       // 암호화 저장
  dateOfBirth: DATE,
  nationality: STRING,
  riskCategory: STRING    // 'Low', 'Medium', 'High', 'PEP'
})

// 거래
(:Transaction {
  id: STRING,
  amount: FLOAT,
  currency: STRING,
  type: STRING,           // 'Transfer', 'Deposit', 'Withdrawal'
  status: STRING,         // 'Pending', 'Completed', 'Blocked', 'Reversed'
  riskScore: FLOAT,
  timestamp: DATETIME,
  channel: STRING         // 'Mobile', 'Web', 'ATM', 'Branch'
})

// 기기
(:Device {
  id: STRING,
  type: STRING,           // 'Mobile', 'Desktop', 'Tablet'
  fingerprint: STRING,
  os: STRING,
  firstSeenAt: DATETIME
})

// IP 주소
(:IPAddress {
  address: STRING,
  country: STRING,
  city: STRING,
  isVPN: BOOLEAN,
  isProxy: BOOLEAN,
  riskLevel: STRING
})

// 전화번호
(:Phone {
  number: STRING,
  country: STRING,
  carrier: STRING,
  isVerified: BOOLEAN
})

// 사기 사건
(:FraudCase {
  id: STRING,
  type: STRING,
  status: STRING,         // 'Open', 'Investigating', 'Confirmed', 'Closed'
  totalLoss: FLOAT,
  detectedAt: DATETIME,
  resolvedAt: DATETIME
})
```

### 3.2 관계 정의

```cypher
// 소유 관계
(c:Customer)-[:OWNS]->(a:Account)

// 거래 관계
(from:Account)-[:SENT {txId: STRING}]->(t:Transaction)
(t:Transaction)-[:RECEIVED_BY]->(to:Account)

// 접속 관계
(a:Account)-[:ACCESSED_FROM {timestamp: DATETIME, sessionId: STRING}]->(d:Device)
(d:Device)-[:CONNECTED_VIA]->(ip:IPAddress)

// 연락처 관계
(c:Customer)-[:HAS_PHONE]->(p:Phone)
(a:Account)-[:REGISTERED_WITH]->(p:Phone)

// 사기 관련
(a:Account)-[:INVOLVED_IN {role: STRING}]->(f:FraudCase)
(t:Transaction)-[:FLAGGED_FOR]->(f:FraudCase)
```

### 3.3 그래프 스키마

```
                        ┌───────────┐
                        │ FraudCase │
                        └─────▲─────┘
                              │ INVOLVED_IN / FLAGGED_FOR
          ┌───────────────────┼───────────────────┐
          │                   │                   │
   ┌──────┴──────┐     ┌──────┴──────┐     ┌──────┴──────┐
   │   Account   │────►│ Transaction │◄────│   Account   │
   └──────┬──────┘     └─────────────┘     └──────┬──────┘
          │ OWNS                                  │
          │                                       │
   ┌──────┴──────┐                         ┌──────┴──────┐
   │  Customer   │                         │  Customer   │
   └──────┬──────┘                         └─────────────┘
          │ HAS_PHONE
          ▼
   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
   │    Phone    │     │   Device    │────►│  IPAddress  │
   └─────────────┘     └──────▲──────┘     └─────────────┘
                              │ ACCESSED_FROM
                       ┌──────┴──────┐
                       │   Account   │
                       └─────────────┘
```

## 4. 핵심 탐지 쿼리

### 4.1 순환 거래 탐지 (자금세탁)

```cypher
// 3-6단계 순환 거래 패턴 탐지
MATCH path = (start:Account)-[:SENT]->(:Transaction)-[:RECEIVED_BY]->
             (a2:Account)-[:SENT]->(:Transaction)-[:RECEIVED_BY]->
             (a3:Account)-[:SENT]->(:Transaction)-[:RECEIVED_BY]->(start)
WHERE ALL(t IN [n IN nodes(path) WHERE n:Transaction]
          WHERE t.timestamp > datetime() - duration('P7D'))
WITH path,
     [t IN nodes(path) WHERE t:Transaction | t.amount] AS amounts,
     [t IN nodes(path) WHERE t:Transaction | t.timestamp] AS times
WHERE reduce(min = amounts[0], a IN amounts | CASE WHEN a < min THEN a ELSE min END) /
      reduce(max = amounts[0], a IN amounts | CASE WHEN a > max THEN a ELSE max END) > 0.9
RETURN
  [a IN nodes(path) WHERE a:Account | a.id] AS involvedAccounts,
  amounts,
  times,
  reduce(total = 0, a IN amounts | total + a) AS totalVolume
ORDER BY totalVolume DESC
```

### 4.2 공유 속성 기반 사기 링 탐지

```cypher
// 같은 기기/IP/전화번호를 공유하는 계정 그룹 탐지
MATCH (a1:Account)-[:ACCESSED_FROM|REGISTERED_WITH]->(shared)<-[:ACCESSED_FROM|REGISTERED_WITH]-(a2:Account)
WHERE a1 <> a2
WITH shared, collect(DISTINCT a1) + collect(DISTINCT a2) AS accounts
WHERE size(accounts) >= 3

// 그룹 내 거래 분석
UNWIND accounts AS acc
OPTIONAL MATCH (acc)-[:SENT]->(:Transaction)-[:RECEIVED_BY]->(other)
WHERE other IN accounts

WITH shared, accounts, count(*) AS internalTx
WHERE internalTx >= 5

RETURN labels(shared)[0] AS sharedType,
       CASE
         WHEN shared:Device THEN shared.fingerprint
         WHEN shared:IPAddress THEN shared.address
         WHEN shared:Phone THEN shared.number
       END AS sharedValue,
       [a IN accounts | a.id] AS suspiciousAccounts,
       size(accounts) AS groupSize,
       internalTx AS internalTransactions
```

### 4.3 실시간 거래 위험 점수 계산

```cypher
// 거래 위험 점수 실시간 계산
MATCH (sender:Account)-[:SENT]->(tx:Transaction {id: $txId})-[:RECEIVED_BY]->(receiver:Account)

// 1. 계정 위험도
WITH tx, sender, receiver,
     sender.riskScore AS senderRisk,
     receiver.riskScore AS receiverRisk

// 2. 거래 패턴 분석
OPTIONAL MATCH (sender)-[:SENT]->(:Transaction)-[:RECEIVED_BY]->(receiver)
WITH tx, sender, receiver, senderRisk, receiverRisk,
     count(*) AS historicalTx

// 3. 시간대 분석 (야간 거래)
WITH tx, sender, receiver, senderRisk, receiverRisk, historicalTx,
     CASE WHEN tx.timestamp.hour >= 0 AND tx.timestamp.hour <= 5 THEN 0.2 ELSE 0 END AS nightBonus

// 4. 금액 분석 (평소 대비)
OPTIONAL MATCH (sender)-[:SENT]->(prevTx:Transaction)
WHERE prevTx.timestamp < tx.timestamp
WITH tx, senderRisk, receiverRisk, historicalTx, nightBonus,
     avg(prevTx.amount) AS avgAmount, stdev(prevTx.amount) AS stdAmount

// 5. 이상치 점수
WITH tx, senderRisk, receiverRisk, historicalTx, nightBonus, avgAmount, stdAmount,
     CASE
       WHEN stdAmount IS NULL OR stdAmount = 0 THEN 0.1
       WHEN abs(tx.amount - avgAmount) > 3 * stdAmount THEN 0.3
       WHEN abs(tx.amount - avgAmount) > 2 * stdAmount THEN 0.2
       ELSE 0
     END AS amountAnomaly

// 6. 첫 거래 상대 보너스
WITH tx, senderRisk, receiverRisk, nightBonus, amountAnomaly,
     CASE WHEN historicalTx = 1 THEN 0.15 ELSE 0 END AS newRecipientBonus

// 최종 점수 계산
WITH tx,
     (senderRisk * 0.2) +
     (receiverRisk * 0.2) +
     nightBonus +
     amountAnomaly +
     newRecipientBonus AS riskScore

SET tx.riskScore = riskScore
RETURN tx.id AS transactionId,
       riskScore,
       CASE
         WHEN riskScore >= 0.7 THEN 'BLOCK'
         WHEN riskScore >= 0.5 THEN 'REVIEW'
         WHEN riskScore >= 0.3 THEN 'MONITOR'
         ELSE 'PASS'
       END AS action
```

### 4.4 계정 탈취 탐지

```cypher
// 새로운 기기/위치에서의 고위험 활동 탐지
MATCH (a:Account)-[access:ACCESSED_FROM]->(d:Device)-[:CONNECTED_VIA]->(ip:IPAddress)
WHERE access.timestamp > datetime() - duration('PT1H')

// 기존 기기/IP 확인
OPTIONAL MATCH (a)-[prevAccess:ACCESSED_FROM]->(prevDevice:Device)-[:CONNECTED_VIA]->(prevIP:IPAddress)
WHERE prevAccess.timestamp < access.timestamp - duration('P30D')

WITH a, d, ip,
     collect(DISTINCT prevDevice.fingerprint) AS knownDevices,
     collect(DISTINCT prevIP.country) AS knownCountries

WHERE NOT d.fingerprint IN knownDevices
  AND NOT ip.country IN knownCountries

// 최근 민감한 활동 확인
OPTIONAL MATCH (a)-[:SENT]->(tx:Transaction)
WHERE tx.timestamp > datetime() - duration('PT1H')
  AND tx.amount > 1000000

WITH a, d, ip, knownDevices, knownCountries, count(tx) AS recentHighValueTx
WHERE recentHighValueTx > 0

RETURN a.id AS accountId,
       d.fingerprint AS newDevice,
       ip.address AS newIP,
       ip.country AS newCountry,
       knownCountries AS usualCountries,
       recentHighValueTx,
       'POTENTIAL_ACCOUNT_TAKEOVER' AS alertType
```

### 4.5 머니뮬 (Money Mule) 탐지

```cypher
// 자금 중계 계정 탐지
MATCH (source)-[:SENT]->(inTx:Transaction)-[:RECEIVED_BY]->(mule:Account)
MATCH (mule)-[:SENT]->(outTx:Transaction)-[:RECEIVED_BY]->(dest)
WHERE outTx.timestamp > inTx.timestamp
  AND outTx.timestamp < inTx.timestamp + duration('PT24H')
  AND outTx.amount >= inTx.amount * 0.9
  AND outTx.amount <= inTx.amount * 0.98  // 2-10% 수수료 추정

WITH mule, count(DISTINCT source) AS uniqueSources,
     count(DISTINCT dest) AS uniqueDests,
     sum(inTx.amount) AS totalIn,
     sum(outTx.amount) AS totalOut

WHERE uniqueSources >= 3 AND uniqueDests >= 2
  AND totalIn - totalOut < totalIn * 0.1

RETURN mule.id AS suspectedMule,
       mule.createdAt AS accountAge,
       uniqueSources,
       uniqueDests,
       totalIn,
       totalOut,
       totalIn - totalOut AS estimatedFee,
       'MONEY_MULE_PATTERN' AS alertType
ORDER BY totalIn DESC
```

## 5. 시스템 아키텍처

### 5.1 실시간 처리 파이프라인

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Data Sources                                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐                │
│  │Core Bank │  │Card Proc │  │ Mobile   │  │  ATM     │                │
│  │ System   │  │ System   │  │   App    │  │ Network  │                │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘                │
└───────┼─────────────┼─────────────┼─────────────┼───────────────────────┘
        │             │             │             │
        └─────────────┼─────────────┼─────────────┘
                      ▼             ▼
              ┌───────────────────────────┐
              │      Apache Kafka         │
              │    (Event Streaming)      │
              └───────────┬───────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
┌───────────────┐ ┌───────────────┐ ┌───────────────┐
│ Real-time     │ │ Graph Update  │ │ Alert         │
│ Scoring       │ │ Service       │ │ Service       │
│ (Flink)       │ │ (Consumer)    │ │               │
└───────┬───────┘ └───────┬───────┘ └───────┬───────┘
        │                 │                 │
        │                 ▼                 │
        │         ┌───────────────┐         │
        │         │    Neo4j      │         │
        │         │  (Primary)    │         │
        │         └───────────────┘         │
        │                 │                 │
        └─────────────────┼─────────────────┘
                          ▼
              ┌───────────────────────────┐
              │    Case Management        │
              │    (Investigation UI)     │
              └───────────────────────────┘
```

### 5.2 탐지 엔진 구성

```python
# Fraud Detection Engine 구조
fraud_detection/
├── ingestion/
│   ├── kafka_consumer.py      # 이벤트 수집
│   └── data_enrichment.py     # 데이터 보강
├── scoring/
│   ├── rule_engine.py         # 규칙 기반 스코어링
│   ├── ml_scorer.py           # ML 모델 스코어링
│   └── graph_scorer.py        # 그래프 기반 스코어링
├── detection/
│   ├── patterns/
│   │   ├── circular_transfer.py
│   │   ├── money_mule.py
│   │   ├── account_takeover.py
│   │   └── collusion.py
│   └── anomaly/
│       ├── statistical.py
│       └── behavioral.py
├── alerting/
│   ├── alert_generator.py
│   ├── case_creator.py
│   └── notification.py
└── investigation/
    ├── case_api.py
    └── visualization.py
```

## 6. 성능 요구사항

### 6.1 SLA 정의

| 메트릭 | 목표 | 임계값 |
|--------|------|--------|
| 실시간 스코어링 지연 | < 50ms | < 100ms |
| 패턴 탐지 지연 | < 200ms | < 500ms |
| 알림 생성 지연 | < 500ms | < 1초 |
| 가용성 | 99.99% | 99.9% |
| 탐지율 (Recall) | > 95% | > 90% |
| 정밀도 (Precision) | > 90% | > 85% |

### 6.2 인덱스 전략

```cypher
// 필수 인덱스
CREATE INDEX account_id FOR (a:Account) ON (a.id);
CREATE INDEX account_risk FOR (a:Account) ON (a.riskScore);
CREATE INDEX tx_id FOR (t:Transaction) ON (t.id);
CREATE INDEX tx_timestamp FOR (t:Transaction) ON (t.timestamp);
CREATE INDEX tx_status FOR (t:Transaction) ON (t.status);
CREATE INDEX ip_address FOR (ip:IPAddress) ON (ip.address);
CREATE INDEX device_fingerprint FOR (d:Device) ON (d.fingerprint);
CREATE INDEX phone_number FOR (p:Phone) ON (p.number);

// 복합 인덱스
CREATE INDEX tx_amount_time FOR (t:Transaction) ON (t.amount, t.timestamp);

// 전문 검색 인덱스
CREATE FULLTEXT INDEX customer_search FOR (c:Customer) ON EACH [c.name];
```

## 7. 구현 로드맵

### Phase 1: 기반 구축 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델, 인프라 | Neo4j 클러스터, Kafka |
| 3-4 | 데이터 파이프라인 | 실시간 수집 |
| 5-6 | 기본 스코어링 | Rule Engine |

### Phase 2: 탐지 개발 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 7-8 | 순환 거래 탐지 | AML 패턴 |
| 9-10 | 계정 탈취 탐지 | ATO 패턴 |
| 11-12 | 공모 사기 탐지 | Collusion 패턴 |

### Phase 3: 고도화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 13-14 | ML 모델 통합 | 하이브리드 스코어링 |
| 15-16 | 조사 UI, 리포팅 | Case Management |

## 8. 보안 및 컴플라이언스

### 8.1 데이터 보안

```yaml
security:
  encryption:
    at_rest: AES-256
    in_transit: TLS 1.3
  pii_handling:
    - id_number: tokenized
    - name: encrypted
    - phone: masked (last 4 digits visible)
  access_control:
    - RBAC enabled
    - audit_logging: all queries
  data_retention:
    - transactions: 7 years
    - alerts: 5 years
    - logs: 2 years
```

### 8.2 규제 준수

| 규제 | 요구사항 | 구현 |
|------|----------|------|
| 자금세탁방지법 | 의심거래 보고 | STR 자동 생성 |
| 개인정보보호법 | 데이터 암호화 | 민감정보 토큰화 |
| 금융실명법 | KYC 확인 | KYC 레벨 관리 |
| GDPR | 데이터 삭제권 | 삭제 워크플로우 |

## 9. 예상 비용

### 9.1 인프라 비용 (월간)

| 항목 | 스펙 | 비용 |
|------|------|------|
| Neo4j Enterprise | 3-node cluster | $3,000 |
| Kafka | 3-broker cluster | $1,500 |
| Flink | Streaming cluster | $1,000 |
| Compute | API servers | $800 |
| Storage | SSD | $500 |
| **합계** | | **~$6,800/월** |

### 9.2 ROI 분석

| 항목 | 연간 추정 |
|------|----------|
| 현재 사기 손실 | $10M |
| 탐지율 향상 (95%) | $5M 절감 |
| 운영 비용 | $82K |
| **순 절감액** | **$4.9M** |
