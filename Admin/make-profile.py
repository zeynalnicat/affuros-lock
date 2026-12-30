"""Generate a removable macOS managed preferences profile. Never installs anything."""
import argparse
import plistlib
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('browser',choices=['Zen','Chrome'])
parser.add_argument('--extension-id')
parser.add_argument('--update-url')
args=parser.parse_args()
if args.browser=='Zen':
    domain='app.zen-browser.zen'
    settings={'EnterprisePoliciesEnabled':True,'Extensions':{'Locked':['affuros-lock-7cf48e31@zen-tools.invalid']}}
else:
    domain='com.google.Chrome'
    if not re.fullmatch('[a-p]{32}',args.extension_id or ''):
        parser.error('Supply the 32-letter production extension ID from the signed CRX or store.')
    url=urlsplit(args.update_url or '')
    if url.scheme!='https' or not url.hostname or url.username or url.password or ';' in args.update_url:
        parser.error('Supply the HTTPS URL of the Chrome update manifest.')
    settings={'ExtensionInstallForcelist':[args.extension_id+';'+args.update_url]}

name='Affuros Lock for '+args.browser
def payload(kind,suffix,content):
    identifier='local.affuros.lock.'+args.browser.lower()+'.'+suffix
    return dict(PayloadType=kind,PayloadIdentifier=identifier,PayloadVersion=1,
                PayloadUUID=str(uuid.uuid5(uuid.NAMESPACE_URL,identifier)).upper(),
                PayloadDisplayName=name,PayloadContent=content)
managed=payload('com.apple.ManagedClient.preferences','preferences',
                {domain:{'Forced':[{'mcx_preference_settings':settings}]}})
profile=payload('Configuration','policy',[managed])
profile.update(PayloadScope='System',PayloadRemovalDisallowed=False,
               PayloadDescription='Restricts disabling and removing Affuros Lock in '+args.browser+'. '+('Force-installs the extension for managed Chrome.' if args.browser=='Chrome' else 'Requires the signed extension to be installed and enabled first.'))
out=Path('Affuros-Lock-'+args.browser+'.mobileconfig')
out.write_bytes(plistlib.dumps(profile))
print(out)
