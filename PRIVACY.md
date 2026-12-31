# Draw Privacy Policy

Last updated: November 15, 2026

Draw is a Mac app made by Runners Co., Ltd for drawing on your screen while you present. It is based on [DrawPen](https://github.com/DmytroVasin/DrawPen). This policy covers every version of Draw.

## What Draw collects

Only error reports when Draw runs into an error (below), and your account details if you sign in with a RUNNERS account (below). Draw has no ads and no analytics. It never sends your drawings anywhere.

## What stays on your computer

Your settings (tools, colors, shortcuts, toolbar position) are saved in Draw's own settings file on your computer. What you draw is kept only in memory and is gone when you quit Draw.

Draw captures the screen when you use screen zoom or save an annotated screen. Screenshots and their window details are saved in the local folder you see in settings. If you are signed in to a RUNNERS account, Draw also sends saved captures and their notes to your other devices signed in to the same account: directly between the devices, or passed through the RUNNERS server (server.system.runners.im) without being stored there. Deleting a capture on one device moves it to the Trash on your other computers. Draw never uploads captures anywhere else. On macOS, screen zoom requires Screen Recording permission. Draw does not ask for Accessibility permission.

## Error reports

When Draw runs into an error, it sends a report to Runners' error tracker (Sentry, sentry.io) so we can fix it. A report holds the kind of error, the lines of Draw's code where it happened, the Draw version and the macOS version.

Before a report leaves the computer, Draw replaces anything that could identify you with `[가림]`: email addresses, sign-in tokens, the user name in folder paths, the computer name and the system user name. It also drops the account, request headers, cookies and the computer name from the report, and does not send the IP address. Draw never sends screenshots, screen recordings, what you draw or console logs. If Draw crashes outright, it does not send a crash dump (a copy of the app's memory) either.

## Updates

Besides error reports and signing in (above and below), this is the only thing Draw connects to the network for. A minute after it starts, and once a day after that, Draw reads the update file from download.runners.im to see whether there is a newer version. If there is, it downloads it and installs it on its own after the Mac has been idle for 10 minutes or when you quit Draw; if you turn off automatic updates in settings, it asks first. The requests carry nothing about you or your computer; like any download, the download server (Amazon CloudFront) sees the computer's IP address. You can turn off **Auto-Check for Updates** in the panel or in settings. **Check for Updates…** does the same check right away.

**Help & Feedback** and the links in the About window open in your web browser.

## Signing in

Signing in is optional and is done from the Account tab in settings. Signed out, Draw works exactly the same, and signing in does not add anything to Draw yet.

Signing in, or making an account there, sends your email and your password, as typed, over an encrypted (HTTPS) connection to the RUNNERS system server (`server.system.runners.im`). Making an account or choosing a new password also sends your email there so the server can mail you a six-digit code. The tokens the server returns are kept on the computer, encrypted with the system keychain. The same account works in Remote, Monitor, Prompt and Split. Choosing **Log Out** from the account badge removes the tokens from the computer.

## Contact

Questions: open an issue at https://github.com/RUNNERS-IM/draw/issues.

---

# Draw 개인정보 처리방침

최종 수정: 2026년 11월 15일

Draw 는 Runners Co., Ltd 가 만드는, 발표할 때 화면 위에 그리는 맥 앱입니다. [DrawPen](https://github.com/DmytroVasin/DrawPen) 을 바탕으로 만들었습니다. 이 방침은 모든 Draw 에 적용됩니다.

## Draw 가 모으는 것

Draw 가 오류를 만났을 때 보내는 오류 보고(아래)와, RUNNERS 계정으로 로그인할 때 보내는 계정 정보(아래)뿐입니다. Draw 에는 광고와 사용 기록 수집이 없습니다. 그린 그림은 어디로도 보내지 않습니다.

## 컴퓨터에만 남는 것

설정(도구 · 색 · 단축키 · 막대 위치)은 컴퓨터 안 Draw 설정 파일에 저장합니다. 그린 그림은 메모리에만 두며 Draw 를 끄면 사라집니다.

Draw 는 확대하거나 그린 화면을 찍을 때 화면을 캡처합니다. 사진과 창 정보는 설정에 표시된 이 맥의 폴더에 저장합니다. RUNNERS 계정으로 로그인해 있으면 찍은 사진과 메모를 같은 계정으로 로그인한 다른 기기로도 보냅니다. 기기끼리 바로 보내거나, RUNNERS 서버(server.system.runners.im)를 거치되 서버에 저장하지 않습니다. 한 기기에서 지우면 다른 컴퓨터에서는 휴지통으로 옮깁니다. 그 밖의 곳으로는 보내지 않습니다. macOS 에서 확대를 쓰려면 화면 기록 권한이 필요합니다. Draw 는 손쉬운 사용 권한을 요청하지 않습니다.

## 오류 보고

Draw 가 오류를 만나면, 고칠 수 있도록 Runners 의 오류 기록 서비스(Sentry, sentry.io)로 보고를 보냅니다. 보고에는 오류 종류, 오류가 난 Draw 코드 줄, Draw 판, macOS 판이 들어갑니다.

보고가 컴퓨터를 떠나기 전에 사람을 알아볼 수 있는 것은 `[가림]` 으로 바꿉니다: 이메일 주소, 로그인 토큰, 폴더 경로 속 사용자 이름, 컴퓨터 이름, 시스템 사용자 이름. 계정 · 요청 머리글 · 쿠키 · 컴퓨터 이름 칸은 보고에서 빼고, IP 주소는 보내지 않습니다. 스크린샷 · 화면 녹화 · 그린 그림 · 콘솔 기록은 보내지 않습니다. 앱이 통째로 죽을 때 남는 충돌 기록(앱 메모리를 그대로 담은 파일)도 보내지 않습니다.

## 업데이트

오류 보고와 로그인(위 · 아래)을 빼면 Draw 가 인터넷에 접속하는 까닭은 이것뿐입니다. 켠 지 1분 뒤, 그 뒤로는 하루에 한 번 download.runners.im의 업데이트 파일을 읽어 새 판이 있는지 봅니다. 새 판이 있으면 내려받아 두고, 맥을 10분 동안 쓰지 않을 때나 Draw 를 끌 때 저절로 설치합니다. 설정에서 자동 업데이트를 끄면 설치하기 전에 묻습니다. 이 요청에는 사용자나 컴퓨터에 관한 정보가 들어가지 않습니다. 다른 내려받기와 마찬가지로 내려받기 서버(Amazon CloudFront)는 컴퓨터의 IP 주소를 볼 수 있습니다. 패널이나 설정에서 **업데이트 자동 확인** 을 끌 수 있습니다. **업데이트 확인…** 은 같은 확인을 바로 합니다.

**도움말 · 피드백** 과 정보 창의 링크는 웹 브라우저에서 열립니다.

## 로그인

로그인은 하고 싶을 때만 설정의 계정 칸에서 합니다. 로그아웃 상태에서도 Draw 는 똑같이 움직이고, 지금은 로그인해도 Draw 에 더해지는 기능이 없습니다.

로그인하거나 그 자리에서 계정을 만들 때 이메일과 입력한 비밀번호를 암호화된 연결(HTTPS)로 RUNNERS 시스템 서버(`server.system.runners.im`)에 보냅니다. 계정을 만들거나 새 비밀번호를 정할 때는 6자리 숫자를 메일로 받도록 이메일도 그 서버에 보냅니다. 서버가 돌려준 토큰은 시스템 키체인으로 암호화해 컴퓨터에 둡니다. 같은 계정을 Remote · Monitor · Prompt · Split 에서도 씁니다. 계정 동그라미에서 **로그아웃** 을 고르면 컴퓨터에서 토큰을 지웁니다.

## 문의

https://github.com/RUNNERS-IM/draw/issues 에 이슈를 남겨 주세요.
