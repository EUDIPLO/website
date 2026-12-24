---
title: "Where the private keys live: KMS, HSMs and secrets in EUDIPLO"
description: Whoever holds an issuer's signing key can issue credentials in its name. Why a key in a database row is a risk, what a KMS or HSM changes, and how EUDIPLO keeps keys and other secrets.
date: 2026-12-10
tags: [deep-dive, security, eudi-wallet]
image:
  src: kms-and-secrets.webp
  alt: "Illustration: A plain document goes into a locked safe that holds a gold key behind a window, and comes out the other side with a seal; the key never leaves the safe. Diplo watches from the right."
draft: true
---

Northbridge University issues its diplomas into the EUDI Wallet. One day an old database backup turns up on a file share that was never meant to be public. Nobody knows who downloaded it.

Most of what is in that backup is annoying to lose. One thing in it is a disaster: the private key that signs the diplomas. Whoever has a copy can now sign a master's degree for anyone they like. Every verifier will accept it, because the signature is real. It was made with the university's own key.

This post is about that key, and the other secrets an issuer or verifier keeps: where they can live, why "in the database" is not good enough for everyone, what a KMS or an HSM changes, and how EUDIPLO handles all of it.

## The problem: the key *is* the issuer

A credential is trusted because of its signature. A verifier follows the signing certificate up to a trust list and finds "Northbridge University, allowed to issue diplomas". How that chain of trust works is the topic of [Trust, explained](/blog/trust-explained/). What matters here is the last link: the verifier never sees the university. It only sees a signature made with a key.

So the private key is the issuer. Anyone who holds it can issue in the university's name, and nothing in the credential tells a forged diploma from a real one.

[![A database backup with the university's private signing key leaks to an attacker. The attacker signs a fake diploma. The verifier follows the certificate to the trust list, finds the university, and accepts it: the signature is valid.](/blog/kms-and-secrets/1-leaked-key.svg)](/blog/kms-and-secrets/1-leaked-key.svg)

Cleaning up after a leak is painful. The university has to stop using the key, get a new certificate, and make sure the old one is no longer trusted. Until then, forged diplomas pass every check. And once the old certificate is no longer trusted, the genuine diplomas signed with it lose that trust too.

For some issuers there is also a legal side. A qualified electronic attestation (QEAA) is sealed with a qualified certificate, and the rules of the qualified trust service provider (QTSP) decide how its key has to be held, typically in certified hardware. A key that sits in a database row doesn't meet them.

## Why the obvious places fall short

**A key in a configuration file.** Config files get committed to Git, copied to every server, attached to support tickets and pasted into chats. Each copy is one more place it can leak from.

**A key in a database row.** Better, but the database is copied all the time: backups, replicas, test copies, exports for debugging. Anyone with read access to the table has the key.

**A key encrypted in the database.** Much better. A stolen backup alone is now useless, because the key is encrypted with a second key that is not in the backup. But to sign, the application decrypts the private key into its own memory. Whoever gets into the running application, or gets both the database and the encryption key, gets the signing key too. And once they have a copy, they keep it.

That last point is the real difference. In every option above, the key *can be copied*. Once it is copied, you can't take it back.

## The idea: a box that signs but never hands out the key

A **key management service (KMS)** turns this around. The key is created inside the KMS and never leaves it. The application doesn't ask for the key. It sends the data to be signed, and gets back a signature.

[![Two setups side by side. Left, the database provider: the encrypted key is loaded from the database, decrypted in EUDIPLO's memory, and used to sign. Right, an external KMS: EUDIPLO sends the data to be signed, the KMS signs inside, and only the signature comes back. The private key never leaves the KMS.](/blog/kms-and-secrets/2-db-vs-kms.svg)](/blog/kms-and-secrets/2-db-vs-kms.svg)

What does that change?

- **A stolen backup or a database dump holds no signing key.** There is nothing to steal.
- **A compromised server can sign while the attacker is inside, but can't take the key along.** Cut off its access to the KMS and nobody can sign any more. What was signed in the meantime still counts, so check the KMS's log: if nothing forged went out, the key and the certificate can stay.
- **Access is controlled in one place.** The KMS decides who may sign with which key, and many of them log every signing call.
- **The trade-off: availability.** If the KMS is down, nothing gets signed. Issuance waits until it is back.

There are several kinds of "box", and they differ in who runs them and how hard they are to break into:

- **A secret manager with a signing engine**, such as HashiCorp Vault's Transit engine. Software you run yourself. The key stays inside Vault.
- **A cloud KMS**, such as AWS KMS. The cloud provider runs it. You control access with the provider's identity and key policies.
- **A hardware security module (HSM)**. Dedicated, tamper-resistant hardware, in your data centre or rented from a cloud. Applications talk to it through the PKCS#11 interface.
- **A remote signing service** following the Cloud Signature Consortium (CSC) API, typically run by a QTSP. This is how you get a qualified seal without running your own certified hardware.

## Signing keys in EUDIPLO

In EUDIPLO a signing key belongs to a **key chain**: a key pair with its certificate chain and one purpose, such as signing credentials, presentation requests, status lists or trust lists. Each key chain lives in a **KMS provider**, and EUDIPLO supports six types:

| `type` | The private key lives in | Use it for |
| --- | --- | --- |
| `db` | The EUDIPLO database, encrypted | Development, small installations |
| `vault` | HashiCorp Vault's Transit engine | Self-hosted production |
| `aws-kms` | AWS KMS | Production on AWS |
| `pkcs11` | A hardware security module | HSMs (SoftHSM, YubiHSM, CloudHSM, …) |
| `http` | Your own remote signing service | Custom key management |
| `csc` | A Cloud Signature Consortium (CSC v2) service | Qualified remote signing |

The provider signs everything the key chain signs: SD-JWT VCs, the `IssuerAuth` of mDOCs, status lists and certificates.

### Configure the providers

Providers are set in `kms.json` in the configuration folder. Without the file, only `db` exists. This one adds Vault and makes it the default:

```json
{
    "defaultProvider": "vault",
    "providers": [
        { "id": "db", "type": "db" },
        {
            "id": "vault",
            "type": "vault",
            "description": "Production Vault",
            "vaultUrl": "${VAULT_ADDR}",
            "vaultToken": "${VAULT_TOKEN}"
        }
    ]
}
```

The Vault token itself is not in the file. A whole `${VAULT_TOKEN}` in a credential field is read from the backend's environment each time the provider is used. More on that below.

Then create a key chain in the provider of your choice:

```bash
curl -X POST https://eudiplo.example.com/api/key-chain \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "usageType": "attestation",
    "type": "standalone",
    "kmsProvider": "vault",
    "alg": "ES256",
    "description": "Credential signing key"
  }'
```

`GET /api/key-chain/providers/health` reports whether each provider answers, and `eudiplo doctor` runs the same check.

Some things worth knowing:

- **Choose the provider before you create keys.** A key chain stays with its provider. AWS KMS, PKCS#11 and CSC can't import keys, so a key for them has to be created there. To move, create a new key chain in the target provider and switch the configurations that use it.
- **External keys can't be exported.** For a key in an external KMS, the export of a key chain contains only the public key. A `db` key is exported only when the operator turns on `KEY_CHAIN_PRIVATE_KEY_EXPORT`, which is off by default.
- **You can still use your own CA.** EUDIPLO can create the key in the KMS and give you a certificate signing request (CSR) for your CA or ecosystem operator. The key never has to be imported.
- **A failed signing call issues nothing.** If the KMS or CSC service is down, the wallet gets an error that tells it to fetch a new nonce and try again. Nothing half-issued is left behind.
- **Qualified attestations** need the qualified certificate in the key chain and the key held as your QTSP's rules require, for example in an HSM (`pkcs11`) or a CSC service (`csc`). EUDIPLO signs; how the key is held is up to you and your QTSP.

### One instance, many tenants

On a shared instance, the global `kms.json` is the operator's **catalogue**. By default every tenant may use every provider in it. `tenants` limits one to some of them, for example an HSM only for two customers:

```json
{
    "providers": [
        { "id": "db", "type": "db" },
        {
            "id": "hsm",
            "type": "pkcs11",
            "library": "/usr/lib/softhsm/libsofthsm2.so",
            "slot": "${PKCS11_SLOT}",
            "pin": "${PKCS11_PIN}",
            "tenants": ["acme", "globex"]
        }
    ]
}
```

A tenant can also add providers of its own, such as its own Vault, through `PUT /api/key-chain/providers/config`. Anything that would use the host or the cloud account of the instance stays in the operator's catalogue: a PKCS#11 library (which the backend loads as native code), mTLS key files, and AWS KMS with the instance's own AWS identity. On a provider that several tenants share, EUDIPLO keeps each tenant to the keys its own key chains hold.

`csc` is the exception to sharing. A CSC provider creates no keys: every key chain on it signs with the one credential the service holds. So it serves one tenant only, and EUDIPLO refuses a second tenant's key chain there with `409`. Give each tenant a CSC provider with a credential of its own, set its `tenants` to that tenant, and don't make it the `defaultProvider` of a shared instance.

## The other secrets EUDIPLO keeps

Signing keys are the most valuable secrets, but not the only ones. An EUDIPLO tenant also holds:

- **API keys** that it sends to your systems: of webhook endpoints, and of attribute providers that deliver the claims for a credential.
- **Upstream client secrets** of chained authorization servers, used to log in at your identity provider.
- **Credentials of KMS providers**, such as a Vault token or an AWS secret access key.
- **Client secrets** of API clients of the built-in authorization server.
- **The key for publishing status lists** to external storage.
- **Personal data in sessions**, such as the claims of an offer and the presented credentials.

[![Three places where secrets can live. The encryption key protects the database, which holds db signing keys, stored secrets, literal API keys and session data. An external KMS holds signing keys, which never leave it. Environment variables and Vault hold values that secret references point to, read when needed and kept only in memory.](/blog/kms-and-secrets/3-where-secrets-live.svg)](/blog/kms-and-secrets/3-where-secrets-live.svg)

### Encryption at rest

Whatever stays in the database is encrypted with AES-256-GCM under one 256-bit key: the private keys of `db` key chains, API keys and client secrets of upstream servers, the credentials of tenant KMS providers, stored secrets, and personal session data. API client secrets are stored only as bcrypt hashes. Public keys, certificates and the rest of the configuration stay in plain text.

`ENCRYPTION_KEY_SOURCE` says where that key comes from:

| `ENCRYPTION_KEY_SOURCE` | The key comes from |
| --- | --- |
| `env` (default) | Derived from `MASTER_SECRET` |
| `vault` | A HashiCorp Vault KV v2 secret |
| `aws` | An AWS Secrets Manager secret |
| `azure` | An Azure Key Vault secret |

```bash
ENCRYPTION_KEY_SOURCE=aws
AWS_REGION=eu-central-1
AWS_ENCRYPTION_SECRET_NAME=eudiplo/encryption-key
```

With the default, whoever has both `MASTER_SECRET` and a copy of the database can decrypt it, so keep the two apart. With `vault`, `aws` or `azure` the key is only in the backend's memory, not in its environment.

Two warnings. There is **no key rotation**: if the key changes (with the default source, that means `MASTER_SECRET`), the stored private keys and session data can't be decrypted any more. And a **database backup is useless without the key**, so back the key up with the database, in a secret manager with versioning.

### Secret references: keep the value out of EUDIPLO

Encryption at rest still means EUDIPLO stores the value. Since EUDIPLO 11.0, a secret field can hold a **reference** instead, and EUDIPLO reads the value from the source when it needs it:

| Reference | Reads |
| --- | --- |
| `${env:EUDIPLO_ACME__SHOP_TOKEN}` | A variable of the backend's environment |
| `${vault:kv/eudiplo/acme/shop#token}` | The key `token` of a Vault KV secret |

The value is kept only in memory and cached for 5 minutes, so a value you rotate in Vault is used at the latest 5 minutes later, without a restart. A reference is not a secret: the API, the audit log and exports show it as written.

Each tenant has a namespace it may use without a grant: the variables starting with `EUDIPLO_<TENANT>__` and, once the operator has connected a Vault with the `SECRET_VAULT_*` variables, the Vault secrets below `<mount>/eudiplo/<tenant>/`. The double underscore keeps `acme` and `acme-shop` apart. A tenant never sees EUDIPLO's own settings, the instance's cloud credentials or another tenant's values. Operator secrets that a tenant may use but not read are granted in a `secret-policy.json`, bound to one field and one address.

### Secrets of a tenant: say where a value may go

There is one trap left. A webhook's API key is sent to the URL the webhook endpoint names. If anyone allowed to edit webhook endpoints could put any reference there, they could point the endpoint at their own server and receive the value.

So these "outbound" fields (the API keys of webhook endpoints and attribute providers, upstream client secrets and the status list publication key) don't name references directly. They name a **secret of the tenant**: a resource that says where the value comes from, which fields may use it, and which addresses it may be sent to.

[![A secret named crm-token reads its value from Vault and allows one field, the attribute provider's API key, and one destination, https://crm.example. An attribute provider whose URL is on crm.example gets the value. An attribute provider pointed at another server is refused with 400, and the value is not sent.](/blog/kms-and-secrets/4-secret-destinations.svg)](/blog/kms-and-secrets/4-secret-destinations.svg)

Someone with the `secrets:manage` role creates the secret:

```bash
curl -X POST https://eudiplo.example.com/api/secrets \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "crm-token",
    "description": "API key of the CRM",
    "source": { "type": "vault", "mount": "kv", "path": "eudiplo/acme/crm", "key": "token" },
    "uses": ["AttributeProvider:auth.config.value"],
    "destinations": ["https://crm.example"]
  }'
```

The attribute provider then names it instead of holding the key:

```json
{
    "id": "member-db",
    "name": "Member database",
    "url": "https://crm.example/claims",
    "auth": {
        "type": "apiKey",
        "config": { "headerName": "x-api-key", "value": { "secretRef": "crm-token" } }
    }
}
```

EUDIPLO checks the field and the address when the entry is saved, and again every time it sends the value. A secret's `source` can also be `env`, or `stored`, which keeps the value encrypted in the database. No request ever returns the value, and `GET /api/secrets/crm-token` lists in `usedBy` everything that names it.

The same idea protects private keys you import from a file. A key chain's private key can be a reference too, but only to the tenant's **keys**: variables starting with `EUDIPLO_<TENANT>__KEY_` or Vault secrets below `<mount>/eudiplo/<tenant>/keys/`. No other field may name those, so nobody can send a private key to a webhook.

## Takeaways

- Whoever holds an issuer's private key can issue credentials in its name, and verifiers can't tell the difference.
- A key that can be copied, from a file, a database row or an application's memory, can leak. Once copied, it can't be taken back.
- A KMS or HSM creates the key inside and only hands out signatures. A compromised server loses access when you cut it off; the key stays safe.
- EUDIPLO signs with `db`, Vault, AWS KMS, PKCS#11 HSMs, CSC services or your own signing service, chosen per key chain. Qualified attestations need a key held as your QTSP requires.
- Everything else EUDIPLO stores is encrypted under one key. Keep that key stable and back it up with the database.
- Since 11.0, secret fields can hold references to environment variables or Vault, and secrets of a tenant decide which fields may use a value and where it may be sent.

## Try it yourself

- Guide: [Key management (KMS)](https://docs.eudiplo.dev/operate/kms), with every provider and `kms.json` setting in the [KMS config reference](https://docs.eudiplo.dev/reference/kms-config)
- Guide: [Encryption keys](https://docs.eudiplo.dev/operate/encryption-keys)
- Cookbook: [Webhook API key from an environment variable](https://docs.eudiplo.dev/cookbooks/secret-references)
- Reference: [Secret references](https://docs.eudiplo.dev/operate/secret-references) and [Secrets of a tenant](https://docs.eudiplo.dev/operate/secrets)
- Reference: [Keys and certificates](https://docs.eudiplo.dev/trust/keys-and-certificates) and the [QEAA profile](https://docs.eudiplo.dev/reference/qeaa-profile)
