# Little Blue World

Vite vanilla-ts + Three.js + MediaPipe로 만든 로우폴리 여행 지구본과 아이슬란드 버스 여행 장면입니다. React/Vue는 사용하지 않습니다.

```sh
npm install
npm run dev
npm run build
npm test
```

## GitHub Pages 배포

1. [저장소의 Settings → Pages](https://github.com/hert7111-max/departingnow/settings/pages)에서 **Build and deployment → Source → GitHub Actions**를 선택합니다.
2. 배포 워크플로가 포함된 변경 사항을 커밋하고 `main`에 푸시합니다. 이후 `main`에 푸시할 때마다 Node.js 24에서 `npm ci`, `npm run build`를 실행하고 `dist/`를 자동 배포합니다.
3. [Actions 탭](https://github.com/hert7111-max/departingnow/actions)에서 **Deploy to GitHub Pages**의 성공 여부를 확인합니다. 같은 화면의 **Run workflow**로 `main`을 수동 배포할 수도 있습니다. 기본 주소는 `https://hert7111-max.github.io/departingnow/`입니다.

워크플로는 Pages에서 사이트 경로를 읽어 Vite 빌드에 전달합니다. 같은 경로로 로컬 빌드를 확인하려면 `npm run build -- --base=/departingnow/`와 `npm run preview -- --base=/departingnow/`를 차례로 실행합니다.

YouTube 키워드 검색을 사용하려면 **Settings → Secrets and variables → Actions → Variables**에 `VITE_YOUTUBE_API_KEY`를 추가한 뒤 다시 배포합니다. 이 값은 브라우저 번들에 포함됩니다. Google Cloud에서 키를 배포 사이트의 출처(`https://hert7111-max.github.io`)와 YouTube Data API v3로 제한하세요. YouTube 영상 URL은 키 없이 대기열에 추가할 수 있습니다.

## 사용 방법

카메라는 HTTPS 또는 localhost에서 사용합니다. 개발 서버는 사용자가 직접 `npm run dev`로 실행합니다.

1. 왼쪽 위 **Enable camera**를 누르고 브라우저 카메라 권한을 허용합니다.
2. 한 손을 카메라 앞에 들어 **검지 끝과 엄지 끝 사이의 중간점**으로 화면의 가상 마우스 커서를 움직입니다. 화면은 거울처럼 좌우로 대응합니다.
3. 지구 위 빈 공간에서 엄지와 검지를 모은 상태로 손을 움직이면 지구가 회전합니다. 손가락을 벌리면 놓습니다.
4. **Iceland** 핀 또는 이름을 가리킨 채 두 손가락을 집는 순간 버스 장면으로 이동합니다. 놓을 때는 추가 클릭하지 않으며, 다시 클릭하려면 한 번 벌렸다가 집습니다. 다른 여행지는 현재 핀 반응까지만 구현했습니다.
5. 버스 화면의 **상단 재생바**에서 요청한 [Iceland YouTube 플레이리스트 영상](https://www.youtube.com/watch?v=8FvSARZSo4U)을 재생·일시정지하거나 음소거할 수 있습니다. 재생바의 원하는 위치를 집으면 해당 구간으로 이동합니다. 키보드로 재생바에 포커스를 두고 방향키 또는 Home/End를 사용할 수도 있습니다.
6. 왼쪽 점 손잡이를 마우스나 터치로 끌거나, 손 추적에서 핀치한 상태로 움직이면 재생바를 옮길 수 있습니다. 손잡이에 키보드 포커스를 두고 방향키로도 이동할 수 있습니다. 재생 중에는 200×200 크기의 원본 YouTube 플레이어를 함께 표시합니다. 일시정지/닫기 시에는 재생바만 남습니다. 브라우저가 손 제스처로 시작하는 재생을 차단하면 표시된 YouTube 창의 Play를 한 번 직접 누릅니다. [YouTube의 오디오/영상 분리 및 플레이어 가림 제한](https://developers.google.com/youtube/terms/developer-policies) 때문에 영상을 숨긴 채 오디오만 재생하지 않습니다.
7. 버스 화면의 오른쪽 위 화살표로 지구에 돌아갑니다. 모바일에서는 복귀 버튼이 오른쪽 아래에 있습니다. 지구로 돌아가거나 브라우저 탭을 숨기면 음악을 일시정지합니다.

캐릭터는 YouTube의 실제 재생 상태와 재생 시간에 연결된 고개 끄덕임·몸 흔들림·발 구르기 동작을 수행합니다. 일시정지·버퍼링·음소거 시 움직임이 잦아듭니다. 영상에 표시된 일곱 곡의 전환 시점과 곡별 추정 템포를 바탕으로 끄덕임 속도와 움직임 크기를 조절합니다.

아이슬란드 버스의 빈 공간을 마우스나 터치로 끌거나, 손 추적에서 핀치한 채 움직이면 시점을 바꿀 수 있습니다. 화면에 포커스를 두고 방향키로 둘러보거나 Home으로 처음 시점에 돌아갈 수 있습니다.

아이슬란드 버스에서 캐릭터 어깨를 클릭하거나 핀치하면 고개를 돌려 손을 흔들고 끄덕입니다. 머리를 누르면 짜증 난 표정과 기호 말풍선이 잠시 나타납니다. 화면에 키보드 포커스를 두고 Enter 또는 Shift+Enter로도 각 반응을 볼 수 있습니다. 음악이 재생되면 책 읽기, 휴대폰 보기, 핫초코 마시기가 번갈아 나타납니다.

재생바의 파형 버튼으로 브라우저에서 현재 탭과 **Share tab audio**를 선택하면 오로라가 실제 저음·중음·고음에 반응합니다. 주파수 계산은 브라우저 안에서 이루어집니다. 공유를 켜기 전에는 곡의 재생 시간과 리듬에 맞춰 오로라가 움직입니다. 파형 버튼을 다시 누르거나 지구 화면으로 돌아가면 공유를 종료합니다.

카메라 영상은 DOM에 표시하지 않습니다. 마이크는 요청하지 않으며, 프레임은 브라우저 안에서 처리합니다. 모델과 WASM은 `public/handtracking/`에서 같은 출처로 불러옵니다. **Turn camera off**, 페이지 종료 또는 인식 초기화 실패 시 카메라 트랙을 정지합니다. 손이 사라지면 잡기를 취소하여 의도치 않은 클릭을 방지합니다.

카메라를 사용하지 못할 때는 마우스/터치 드래그와 여행지 클릭도 가능합니다. 휠/두 손가락 핀치 또는 ± 버튼으로 제한된 범위에서 확대합니다. 지구본에 키보드 포커스를 두면 방향키와 ± 키로 조작하고, Escape로 버스에서 지구에 돌아갑니다. `#/iceland` 주소로 버스 장면에 직접 들어갈 수도 있습니다.

- `src/earth.ts`: 실제 해안선 기반 지구 메시와 지리 좌표
- `src/character.ts`: 공유 캐릭터 모델, 자전거 주행과 헤드폰을 낀 승객
- `src/iceland.ts`: 버스 내부, 설산, 눈 쌓인 마을, 불빛과 눈발
- `src/hand-tracking.ts`: 카메라 권한과 수명 관리, 손 인식, 핀치 상태와 가상 커서
- `src/audio.ts`: 공식 YouTube IFrame Player API, 재생바와 구간 이동, 재생 상태
- `src/playback.ts`: 캐릭터에 전달하는 미디어 시간 보간
- `src/clouds.ts`: 로우폴리 구름
- `src/main.ts`: 씬, 주행 경로, 핀, 가림 판정, 조작
- `src/style.css`: 하늘, 레트로 질감, 여행지 라벨
- `public/`: 정적 파일
- `templates/`: 템플릿 보관용
- `tests/hand-pointer.test.ts`: 핀치 안정화, 커서 좌표, 손 인식 손실 시 취소 테스트
- `tests/playback.test.ts`: 재생·일시정지·구간 이동 시 미디어 시간 테스트

`npm test`는 TypeScript 직접 실행을 지원하는 Node.js 환경에서 실행합니다. 개발에 사용한 버전은 Node.js 24입니다. 실제 카메라의 감도는 조명·손과 카메라의 거리·기기 성능에 따라 확인이 필요합니다.

지형 데이터: [Natural Earth 1:110m land](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson), public domain. 발리는 이 스타일에서 보이도록 약간 확대했습니다. 3D 모델·구름·아이슬란드 풍경은 코드로 생성합니다. 첨부된 사진은 설산 형태와 색감의 참고 자료로만 사용했으며 원본 사진을 배포 파일에 포함하지 않았습니다.

손 인식: [Google MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js), `@mediapipe/tasks-vision` 1.2.3 (Apache-2.0). WASM은 같은 패키지 버전에서 복사했으며, 모델은 [공식 모델 저장소](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)에서 받았습니다.
