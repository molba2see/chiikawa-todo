# Google 로그인 연결

앱과 Google 인증 코드는 준비되어 있습니다. Google Cloud의 OAuth 클라이언트 최초 생성은 계정 소유자가 콘솔에서 진행해야 합니다.

1. [Google Auth Platform](https://console.cloud.google.com/auth/clients)을 열고 프로젝트를 선택하거나 생성합니다.
2. 처음이면 시작하기에서 앱 이름을 **먼작귀 할 일 노트**, 지원·연락 이메일을 **molba2see@gmail.com**, 대상을 **외부(External)**로 설정합니다.
3. 대상(Audience)의 테스트 사용자에 **molba2see@gmail.com**을 추가합니다.
4. 클라이언트 만들기 → **웹 애플리케이션**을 선택하고 승인된 리디렉션 URI에 아래 주소를 추가합니다.

```text
https://chiikawa.54.180.143.60.sslip.io/auth/google/callback
```

5. 생성된 클라이언트의 **JSON 다운로드**를 눌러 PC의 다운로드 폴더에 저장하고, 대화에 다운로드했다고 알려주세요. 클라이언트 보안 비밀번호를 채팅에 붙여넣을 필요는 없습니다.

연결은 아래 도구로 수행합니다. JSON은 소스 저장소에 넣지 않고, 보안 비밀번호는 서버의 보호된 환경 파일에만 저장합니다.

```powershell
node deploy/ec2/configure-google.mjs "다운로드한 JSON의 경로"
```

연결 이후에는 **molba2see@gmail.com**만 기존 할 일에 접근할 수 있고, 기존 ChatGPT 브라우저 로그인은 Google 로그인으로 전환됩니다. 대화에서 관리하는 연결은 그대로 유지됩니다.

