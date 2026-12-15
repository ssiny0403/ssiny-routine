# 방학 정원 (씬잉글리쉬 스튜디오 방학특강 인증 앱)

아이들이 매일 공부한 교재를 사진으로 인증하면 식물이 자라는 웹앱입니다.
선생님은 한 화면에서 8명 전체의 인증 현황을 확인합니다.

## 기획 요약

| 항목 | 내용 |
|---|---|
| 사용자 | 학생 8명(코드 로그인), 선생님 1명(이메일 로그인) |
| 기간 | 시작일~종료일 설정, 최장 60일. 인증하는 요일 선택(기본 월~금) |
| 인증 | 날짜별로 사진 여러 장 가능. 1장 이상이면 그날 인증 완료 |
| 보충 | 빠진 날은 기간 중 언제든 보충 가능. 선생님 화면에는 '보충'으로 구분 표시 |
| 개인정보 | 학생은 자기 사진만 볼 수 있음 (서버 규칙으로 차단, 화면 숨김이 아님) |
| 성장 | 인증 일수 기준 8단계(씨앗→새싹→떡잎→줄기→잎→봉오리→활짝→완성). 40일 인증하면 완성 (`plants.js`의 `GROWTH_DAYS`에서 변경) |
| 식물 | 해바라기, 토마토, 딸기, 벚꽃 중 시작할 때 선택 |
| 정원 꾸미기 | 인증이 쌓이면 구름, 나비, 무지개, 집, 트로피 등 14개 선물이 열리고 정원에 놓거나 치울 수 있음 |
| 선생님 화면 | 한눈에 보기(학생×날짜 표), 날짜별 사진, 사진별 도장·코멘트, 학생 추가/삭제, 기간·요일 설정 |
| 사진 | 올리기 전에 폰에서 1280px JPEG로 줄여서 저장 (학생 8명 × 60일 기준 약 0.5~1GB 이내) |

## 파일 구성

- `index.html`, `style.css`, `app.js`: 화면과 동작
- `plants.js`: 식물 그림(SVG), 성장 단계, 정원 선물 목록
- `backend.js`: 데이터 저장 (Supabase 연결 / 체험 모드)
- `config.js`: Supabase 주소와 키를 넣는 곳
- `supabase-schema.sql`: 데이터베이스와 보안 규칙 (한 번만 실행)

## 바로 체험해 보기

`config.js`가 비어 있으면 체험 모드로 열립니다. (이 브라우저에만 저장되는 연습용)
학생 코드 `demo01`~`demo08`, 선생님 `teacher@demo` / `1234`.

```bash
cd vacation-garden && python3 -m http.server 8000
```

## 실제로 쓰기 (한 번만 설정)

1. https://supabase.com 에서 무료 프로젝트를 만듭니다.
2. 왼쪽 **Authentication → Providers → Email** 에서 **Confirm email을 끕니다.**
3. **SQL Editor**에 `supabase-schema.sql` 전체를 붙여 넣고 Run 합니다.
4. **Authentication → Users → Add user**로 선생님 이메일·비밀번호 계정을 만들고(Auto Confirm 체크), SQL Editor에서 실행합니다.
   ```sql
   insert into profiles (id, name, role)
   select id, '선생님', 'teacher' from auth.users where email = '선생님이메일';
   ```
5. **Project Settings → API**의 `Project URL`과 `anon public` 키를 `config.js`에 넣습니다.
6. 이 폴더를 올려서 접속 주소를 만듭니다. 저장소에서 GitHub Pages를 켜면 `https://<계정>.github.io/ssiny-routine/vacation-garden/` 로 열립니다.
7. 선생님으로 접속 → **학생 · 설정**에서 기간을 정하고 학생 8명을 추가합니다. 코드는 자동 생성되며, **코드 목록 복사**로 아이들에게 전달합니다.

## 알아둘 점

- 학생 코드는 비밀번호 역할이라 추측하기 어려운 6자리 랜덤 코드를 권장합니다. (자동 생성됨)
- 학생 코드는 수정할 수 없습니다. 바꾸려면 삭제 후 새로 추가해야 하고, 그 학생의 사진도 함께 지워집니다.
- Supabase 무료 플랜은 일주일 이상 접속이 없으면 일시 정지됩니다. 매일 쓰는 용도에서는 문제없습니다.
- 학생 로그인용 이메일 도메인은 `config.js`의 `STUDENT_EMAIL_DOMAIN`에서 바꿀 수 있습니다. (실제 메일은 발송되지 않습니다)
