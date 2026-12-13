import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#ECE7E8" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Festevent" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" type="image/png" sizes="48x48" href="/brand/favicon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/brand/apple-touch-icon-180.png" />
        <link rel="apple-touch-icon" sizes="167x167" href="/brand/apple-touch-icon-167.png" />
        <link rel="apple-touch-icon" sizes="152x152" href="/brand/apple-touch-icon-152.png" />
        <title>Festevent — Festival OS by JAMEE Labs</title>
        <meta name="description" content="Festevent is a JAMEE Labs service for running school, college, and cultural festivals — registrations, clash-free schedules, digital judging, live leaderboards, and custom festival sites." />
        <script src="/festival-curtain.js?v=20261212a" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: `
          #portal-bootstrap-loader{display:none}
          html[data-public-candidate],html[data-public-candidate] body{background:#ECE7E8!important}
          html[data-private-loading] body{background:#ECE7E8!important}
          html[data-private-loading] #portal-bootstrap-loader{display:flex;flex-direction:column;gap:14px;position:fixed;inset:0;z-index:99999;align-items:center;justify-content:center;background:#ECE7E8}
          .bootstrap-mark{width:64px;height:64px;border-radius:16px;overflow:hidden;border:1px solid rgba(29,30,32,0.12);box-shadow:0 12px 28px -10px rgba(29,30,32,0.18)}
          .bootstrap-mark img{width:100%;height:100%;display:block;object-fit:cover}
          .bootstrap-spectrum{display:flex;gap:6px;align-items:center}
          .bootstrap-spectrum i{display:block;width:18px;height:5px;border-radius:999px;animation:fest-pulse 1.3s cubic-bezier(0.22,1,0.36,1) infinite}
          .bootstrap-spectrum i:nth-child(1){background:#0B70B8;animation-delay:0ms}
          .bootstrap-spectrum i:nth-child(2){background:#0C8B69;animation-delay:110ms}
          .bootstrap-spectrum i:nth-child(3){background:#F2A723;animation-delay:220ms}
          .bootstrap-spectrum i:nth-child(4){background:#E85A28;animation-delay:330ms}
          .bootstrap-spectrum i:nth-child(5){background:#F3B5C2;animation-delay:440ms}
          @keyframes fest-pulse{0%,100%{opacity:.35;transform:scaleY(.85)}50%{opacity:1;transform:scaleY(1.25)}}
          @media(prefers-reduced-motion:reduce){.bootstrap-spectrum i{animation:none;opacity:1}}
        ` }} />
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){var p=location.pathname;if(/^\\/candidate(\\/|$)/.test(p)){document.documentElement.setAttribute('data-public-candidate','');var l=document.createElement('link');l.id='candidate-portal-manifest';l.rel='manifest';l.href='/candidate-manifest.json';document.head.appendChild(l);window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__candidatePortalInstallEvent=e;window.dispatchEvent(new Event('candidateportalinstallavailable'));});window.addEventListener('appinstalled',function(){try{localStorage.setItem('festevent_candidate_app_installed_v1','1');}catch(_){}window.__candidatePortalInstallEvent=null;});if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js',{scope:'/candidate/'}).catch(function(){});},{once:true});}return;}if(/^\\/candidate-search(\\/|$)/.test(p)){document.documentElement.setAttribute('data-public-candidate','');return;}if(p==='/'||/^\\/(leaderboard|participant-result|unavailable)(\\/|$)/.test(p))return;
          window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__mainPortalInstallEvent=e;window.dispatchEvent(new Event('mainportalinstallavailable'));});
          window.addEventListener('appinstalled',function(){window.__mainPortalInstallEvent=null;});
          if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});},{once:true});}
          document.documentElement.setAttribute('data-private-loading','');
        })();
        ` }} />
      </head>
      <body style={{ backgroundColor: '#ECE7E8' }}>
        <div id="portal-bootstrap-loader" role="status" aria-label="Loading">
          <div className="bootstrap-mark">
            <img src="/brand/festevent-icon-192.png" alt="Festevent" width={64} height={64} />
          </div>
          <div className="bootstrap-spectrum" aria-hidden="true">
            <i /><i /><i /><i /><i />
          </div>
        </div>
        {children}
      </body>
    </html>
  );
}
