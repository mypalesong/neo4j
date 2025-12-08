---
sidebar_position: 8
---

# 의료 정보 시스템

Neo4j 기반 의료 지식 그래프 및 임상 의사결정 지원 시스템 기획서

## 1. 개요

### 1.1 프로젝트 목적
질병, 증상, 약물, 치료법 간의 복잡한 관계를 그래프로 모델링하여 약물 상호작용 검사, 질병 위험 예측, 진단 지원, 임상 시험 매칭을 제공하는 의료 지식 관리 시스템 구축.

### 1.2 비즈니스 목표
- 약물 부작용 사전 예방 90%
- 진단 정확도 향상 25%
- 임상 의사결정 시간 40% 단축
- 환자 안전 사고 50% 감소

### 1.3 핵심 기능
1. **약물 상호작용**: 처방 전 약물 간 상호작용 검사
2. **질병 예측**: 현재 상태 기반 합병증 위험 예측
3. **진단 지원**: 증상 기반 가능 질병 추론
4. **치료 경로**: 최적 치료 계획 추천

## 2. 데이터 모델

### 2.1 노드 정의

```cypher
// 질병
(:Disease {
  id: STRING,           // ICD-10 코드
  name: STRING,
  category: STRING,     // 'Cardiovascular', 'Metabolic', 'Infectious' 등
  severity: STRING,     // 'Mild', 'Moderate', 'Severe', 'Critical'
  prevalence: FLOAT,    // 유병률
  description: STRING
})

// 증상
(:Symptom {
  id: STRING,
  name: STRING,
  category: STRING,     // 'Pain', 'Fever', 'Respiratory' 등
  severity: STRING,
  commonness: FLOAT     // 흔한 정도 (0-1)
})

// 약물
(:Drug {
  id: STRING,           // RxNorm 코드
  name: STRING,
  genericName: STRING,
  brandNames: LIST,
  drugClass: STRING,    // 'Antibiotic', 'Antihypertensive' 등
  formulation: STRING,  // 'Tablet', 'Injection', 'Cream'
  controlled: BOOLEAN
})

// 성분
(:Ingredient {
  id: STRING,
  name: STRING,
  type: STRING          // 'Active', 'Inactive'
})

// 치료법
(:Treatment {
  id: STRING,
  name: STRING,
  type: STRING,         // 'Medication', 'Surgery', 'Therapy', 'Lifestyle'
  effectiveness: FLOAT,
  riskLevel: STRING
})

// 환자
(:Patient {
  id: STRING,           // 암호화된 ID
  birthYear: INTEGER,
  gender: STRING,
  bloodType: STRING
})

// 의료진
(:Provider {
  id: STRING,
  name: STRING,
  specialty: STRING,
  department: STRING
})

// 임상 시험
(:ClinicalTrial {
  id: STRING,           // NCT 번호
  title: STRING,
  phase: STRING,        // 'Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'
  status: STRING,       // 'Recruiting', 'Active', 'Completed'
  targetDisease: STRING,
  sponsor: STRING
})

// 유전자
(:Gene {
  id: STRING,
  name: STRING,
  chromosome: STRING,
  function: STRING
})
```

### 2.2 관계 정의

```cypher
// 질병-증상 관계
(d:Disease)-[:PRESENTS_WITH {
  frequency: FLOAT,     // 빈도 (0-1)
  specificity: FLOAT,   // 특이도
  onset: STRING         // 'Early', 'Late', 'Variable'
}]->(s:Symptom)

// 질병-질병 관계
(d1:Disease)-[:INCREASES_RISK {
  factor: FLOAT,        // 상대 위험도
  mechanism: STRING
}]->(d2:Disease)

(d1:Disease)-[:COMPLICATION_OF]->(d2:Disease)
(d1:Disease)-[:COMORBID_WITH]->(d2:Disease)

// 약물-질병 관계
(drug:Drug)-[:TREATS {
  effectiveness: FLOAT,
  firstLine: BOOLEAN,
  dosage: STRING
}]->(disease:Disease)

(drug:Drug)-[:CONTRAINDICATED_FOR {
  reason: STRING,
  severity: STRING      // 'Absolute', 'Relative'
}]->(disease:Disease)

// 약물-약물 상호작용
(d1:Drug)-[:INTERACTS_WITH {
  severity: STRING,     // 'Major', 'Moderate', 'Minor'
  mechanism: STRING,
  effect: STRING,
  management: STRING
}]->(d2:Drug)

// 약물-성분
(drug:Drug)-[:CONTAINS {amount: FLOAT, unit: STRING}]->(ing:Ingredient)

// 환자 관계
(p:Patient)-[:DIAGNOSED_WITH {
  date: DATE,
  status: STRING        // 'Active', 'Resolved', 'Chronic'
}]->(d:Disease)

(p:Patient)-[:PRESCRIBED {
  date: DATE,
  dosage: STRING,
  frequency: STRING,
  duration: STRING
}]->(drug:Drug)

(p:Patient)-[:ALLERGIC_TO {severity: STRING}]->(substance)

// 유전자 관계
(g:Gene)-[:ASSOCIATED_WITH {
  evidenceLevel: STRING
}]->(d:Disease)

(drug:Drug)-[:METABOLIZED_BY]->(g:Gene)
```

### 2.3 의료 지식 그래프

```
                          ┌──────────┐
                          │   Gene   │
                          └────▲─────┘
                               │ ASSOCIATED_WITH
                               │
┌──────────┐           ┌───────┴───────┐           ┌──────────┐
│ Symptom  │◄──────────│    Disease    │──────────►│Treatment │
└──────────┘           └───────┬───────┘           └──────────┘
  PRESENTS_WITH                │                      TREATS
                               │ INCREASES_RISK
                               ▼
                       ┌───────────────┐
                       │    Disease    │
                       └───────┬───────┘
                               │ TREATS (reverse)
                               ▼
┌──────────┐           ┌───────────────┐           ┌──────────┐
│Ingredient│◄──────────│     Drug      │──────────►│  Drug    │
└──────────┘  CONTAINS └───────────────┘           └──────────┘
                               │                    INTERACTS_WITH
                               │ PRESCRIBED
                               ▼
                       ┌───────────────┐
                       │    Patient    │
                       └───────────────┘
```

## 3. 핵심 Cypher 쿼리

### 3.1 약물 상호작용 검사

```cypher
// 환자의 현재 처방약 간 상호작용 검사
MATCH (p:Patient {id: $patientId})-[:PRESCRIBED]->(drug:Drug)
WHERE NOT EXISTS {
  MATCH (p)-[presc:PRESCRIBED]->(drug)
  WHERE presc.endDate IS NOT NULL AND presc.endDate < date()
}

WITH collect(drug) AS currentMeds

// 모든 약물 쌍의 상호작용 확인
UNWIND currentMeds AS drug1
UNWIND currentMeds AS drug2
WITH drug1, drug2
WHERE id(drug1) < id(drug2)

OPTIONAL MATCH (drug1)-[i:INTERACTS_WITH]-(drug2)
WHERE i IS NOT NULL

RETURN drug1.name AS drug1,
       drug2.name AS drug2,
       i.severity AS severity,
       i.effect AS effect,
       i.mechanism AS mechanism,
       i.management AS recommendation
ORDER BY
  CASE i.severity
    WHEN 'Major' THEN 1
    WHEN 'Moderate' THEN 2
    WHEN 'Minor' THEN 3
    ELSE 4
  END
```

### 3.2 새 처방 안전성 검사

```cypher
// 새 약물 처방 전 안전성 검사
MATCH (p:Patient {id: $patientId})
MATCH (newDrug:Drug {id: $newDrugId})

// 1. 현재 복용 중인 약물과의 상호작용
CALL {
  WITH p, newDrug
  MATCH (p)-[:PRESCRIBED]->(current:Drug)
  OPTIONAL MATCH (newDrug)-[i:INTERACTS_WITH]-(current)
  RETURN collect({
    drug: current.name,
    severity: i.severity,
    effect: i.effect
  }) AS drugInteractions
}

// 2. 환자 질환과의 금기
CALL {
  WITH p, newDrug
  MATCH (p)-[:DIAGNOSED_WITH {status: 'Active'}]->(disease:Disease)
  OPTIONAL MATCH (newDrug)-[c:CONTRAINDICATED_FOR]->(disease)
  RETURN collect({
    disease: disease.name,
    severity: c.severity,
    reason: c.reason
  }) AS contraindications
}

// 3. 알러지 확인
CALL {
  WITH p, newDrug
  MATCH (p)-[:ALLERGIC_TO]->(allergen)
  MATCH (newDrug)-[:CONTAINS]->(ing:Ingredient)
  WHERE ing.name = allergen.name OR allergen.name = newDrug.drugClass
  RETURN collect({
    allergen: allergen.name,
    severity: allergen.severity
  }) AS allergyRisks
}

// 결과 종합
WITH drugInteractions, contraindications, allergyRisks,
     [i IN drugInteractions WHERE i.severity = 'Major'] AS majorInteractions,
     [c IN contraindications WHERE c.severity = 'Absolute'] AS absoluteContra

RETURN {
  canPrescribe: size(majorInteractions) = 0 AND size(absoluteContra) = 0 AND size(allergyRisks) = 0,
  riskLevel: CASE
    WHEN size(majorInteractions) > 0 OR size(absoluteContra) > 0 THEN 'HIGH'
    WHEN size(allergyRisks) > 0 THEN 'HIGH'
    WHEN size([i IN drugInteractions WHERE i.severity = 'Moderate']) > 0 THEN 'MEDIUM'
    ELSE 'LOW'
  END,
  drugInteractions: drugInteractions,
  contraindications: contraindications,
  allergyRisks: allergyRisks,
  recommendations: CASE
    WHEN size(majorInteractions) > 0 THEN '대체 약물 검토 필요'
    WHEN size(absoluteContra) > 0 THEN '금기 사항 확인 - 처방 불가'
    ELSE '처방 가능 (모니터링 권장)'
  END
} AS safetyCheck
```

### 3.3 질병 위험 예측

```cypher
// 현재 질병 기반 합병증/관련 질병 위험 예측
MATCH (p:Patient {id: $patientId})-[:DIAGNOSED_WITH]->(current:Disease)

// 위험 증가 질병 탐색
MATCH (current)-[r:INCREASES_RISK|COMPLICATION_OF]->(risk:Disease)
WHERE NOT (p)-[:DIAGNOSED_WITH]->(risk)

// 복합 위험 계산
WITH p, risk, collect({
  from: current.name,
  relationship: type(r),
  factor: COALESCE(r.factor, 1.5)
}) AS riskFactors

// 기저 유병률 + 위험 인자
WITH risk, riskFactors,
     risk.prevalence AS basePrevalence,
     reduce(totalRisk = 1.0, rf IN riskFactors | totalRisk * rf.factor) AS combinedRiskFactor

RETURN risk {
  .id, .name, .category, .severity,
  basePrevalence: basePrevalence,
  riskFactors: riskFactors,
  adjustedRisk: basePrevalence * combinedRiskFactor,
  riskLevel: CASE
    WHEN basePrevalence * combinedRiskFactor > 0.3 THEN 'HIGH'
    WHEN basePrevalence * combinedRiskFactor > 0.1 THEN 'MODERATE'
    ELSE 'LOW'
  END,
  preventiveMeasures: [
    (drug:Drug)-[:PREVENTS]->(risk) |
    drug {.name, .drugClass}
  ][0..3]
}
ORDER BY adjustedRisk DESC
LIMIT 10
```

### 3.4 증상 기반 진단 지원

```cypher
// 입력된 증상으로 가능한 질병 추론
WITH $symptoms AS inputSymptoms  // ['두통', '발열', '기침']

MATCH (d:Disease)-[r:PRESENTS_WITH]->(s:Symptom)
WHERE s.name IN inputSymptoms

WITH d, collect({
  symptom: s.name,
  frequency: r.frequency,
  specificity: r.specificity
}) AS matchedSymptoms,
count(s) AS matchCount

// 질병의 전체 증상 수
MATCH (d)-[:PRESENTS_WITH]->(allSymptom:Symptom)
WITH d, matchedSymptoms, matchCount, count(allSymptom) AS totalSymptoms

// 점수 계산
WITH d, matchedSymptoms,
     toFloat(matchCount) / totalSymptoms AS coverage,
     reduce(score = 0.0, ms IN matchedSymptoms |
       score + ms.frequency * ms.specificity) AS matchScore

WHERE coverage >= 0.3  // 최소 30% 증상 매칭

RETURN d {
  .id, .name, .category, .severity,
  matchedSymptoms: matchedSymptoms,
  coverage: round(coverage * 100) + '%',
  confidenceScore: round(matchScore * coverage * 100) / 100,
  additionalSymptomsToCheck: [
    (d)-[r:PRESENTS_WITH]->(s:Symptom)
    WHERE NOT s.name IN $symptoms AND r.frequency > 0.5 |
    s.name
  ][0..5],
  recommendedTests: [
    (d)<-[:DIAGNOSES]-(test:DiagnosticTest) |
    test.name
  ][0..3]
}
ORDER BY confidenceScore DESC
LIMIT 5
```

### 3.5 임상 시험 매칭

```cypher
// 환자 프로필에 맞는 임상 시험 찾기
MATCH (p:Patient {id: $patientId})
MATCH (p)-[:DIAGNOSED_WITH]->(disease:Disease)

// 활성 임상 시험 찾기
MATCH (trial:ClinicalTrial {status: 'Recruiting'})
WHERE trial.targetDisease = disease.name
   OR disease.category IN trial.categories

// 포함/제외 기준 확인
WITH p, trial

// 연령 기준
WHERE (date().year - p.birthYear) >= trial.minAge
  AND (date().year - p.birthYear) <= trial.maxAge

// 제외 조건 확인
OPTIONAL MATCH (p)-[:DIAGNOSED_WITH]->(excluded:Disease)
WHERE excluded.name IN trial.exclusionCriteria

WITH p, trial, count(excluded) AS exclusionCount
WHERE exclusionCount = 0

RETURN trial {
  .id, .title, .phase, .sponsor,
  targetDisease: trial.targetDisease,
  location: trial.sites,
  eligibilityScore: 0.9  // 계산된 적합도
}
ORDER BY trial.phase DESC
LIMIT 10
```

## 4. 시스템 아키텍처

### 4.1 전체 구성도

```
┌─────────────────────────────────────────────────────────────────┐
│                    Healthcare Data Sources                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │   EMR    │ │ DrugBank │ │ ICD-10   │ │ClinicalTr│           │
│  │ (Epic)   │ │          │ │ SNOMED   │ │ ials.gov │           │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘           │
└───────┼────────────┼────────────┼────────────┼──────────────────┘
        │            │            │            │
        └────────────┴────────────┴────────────┘
                           │
                           ▼
              ┌───────────────────────────┐
              │   FHIR Integration Layer  │
              │      (HL7 FHIR R4)        │
              └───────────┬───────────────┘
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
┌─────────────────┐ ┌─────────────┐ ┌─────────────────┐
│   Clinical      │ │   Neo4j     │ │   ML Models     │
│   Rules Engine  │ │   (Graph)   │ │   (Prediction)  │
└────────┬────────┘ └──────┬──────┘ └────────┬────────┘
         │                 │                 │
         └─────────────────┼─────────────────┘
                           │
                           ▼
              ┌───────────────────────────┐
              │     HIPAA Compliant       │
              │       API Gateway         │
              └───────────┬───────────────┘
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
┌─────────────────┐ ┌─────────────┐ ┌─────────────────┐
│  Provider       │ │  Pharmacy   │ │  Patient        │
│  Portal         │ │  System     │ │  App            │
└─────────────────┘ └─────────────┘ └─────────────────┘
```

### 4.2 보안 아키텍처

```yaml
# HIPAA 컴플라이언스 설정
security:
  encryption:
    at_rest: AES-256
    in_transit: TLS 1.3
    key_management: AWS KMS / HashiCorp Vault

  access_control:
    authentication: OAuth 2.0 / SAML
    authorization: RBAC + ABAC
    mfa: required

  audit:
    all_queries: logged
    phi_access: detailed_logging
    retention: 7_years

  data_handling:
    phi_fields:
      - patient.id (tokenized)
      - patient.name (encrypted)
      - patient.ssn (not_stored)
    de_identification: Safe Harbor method
```

## 5. 규제 준수

### 5.1 주요 규제

| 규제 | 요구사항 | 구현 |
|------|----------|------|
| HIPAA | PHI 보호 | 암호화, 접근 제어, 감사 로그 |
| HITECH | 위반 통지 | 자동 알림 시스템 |
| FDA 21 CFR Part 11 | 전자 기록 | 디지털 서명, 감사 추적 |
| GDPR | 환자 권리 | 동의 관리, 삭제권 |

### 5.2 데이터 거버넌스

```cypher
// 접근 로그 기록
CREATE (log:AuditLog {
  id: randomUUID(),
  userId: $userId,
  action: $action,
  resourceType: $resourceType,
  resourceId: $resourceId,
  timestamp: datetime(),
  ipAddress: $ip,
  reason: $reason
})
```

## 6. 구현 로드맵

### Phase 1: 기반 구축 (8주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델, 보안 설계 | HIPAA 준수 아키텍처 |
| 3-4 | 의약품 DB 연동 | DrugBank 통합 |
| 5-6 | 질병 코드 연동 | ICD-10, SNOMED |
| 7-8 | 약물 상호작용 엔진 | Interaction API |

### Phase 2: 임상 기능 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 9-10 | 진단 지원 기능 | Diagnosis API |
| 11-12 | 위험 예측 기능 | Risk Prediction |
| 13-14 | EMR 연동 | FHIR Integration |

### Phase 3: 고도화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 15-16 | ML 모델 통합 | Predictive Models |
| 17-18 | 임상 시험 매칭 | Trial Matching |

## 7. 측정 지표

### 7.1 임상 효과 지표

| 지표 | 현재 | 목표 |
|------|------|------|
| 약물 부작용 발생률 | 5% | 1% |
| 진단 소요 시간 | 30분 | 15분 |
| 처방 오류율 | 2% | 0.5% |
| 임상 시험 매칭율 | 5% | 20% |

### 7.2 시스템 지표

| 지표 | 목표 |
|------|------|
| API 응답시간 (P95) | < 100ms |
| 가용성 | 99.99% |
| 상호작용 검사 정확도 | > 99% |

## 8. 예상 비용

### 8.1 인프라 (월간)

| 항목 | 비용 |
|------|------|
| Neo4j Enterprise (HIPAA) | $2,500 |
| HIPAA 호환 클라우드 | $3,000 |
| 의약품 DB 라이선스 | $5,000 |
| 보안/컴플라이언스 | $2,000 |
| **합계** | **~$12,500/월** |

### 8.2 ROI 분석

| 항목 | 연간 효과 |
|------|----------|
| 약물 부작용 예방 | $2M (소송/치료비) |
| 진단 효율화 | $500K |
| 처방 오류 감소 | $300K |
| **총 효과** | **$2.8M** |
