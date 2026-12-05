import { describe, expect, it } from 'vitest'
import { convertConfiguration } from './config'

describe('conversion de configuracion remota', () => {
  it('mapea reglas, listas y catalogo TLD', () => {
    const config = convertConfiguration({
      protectionEnabled: true,
      sensitivity: 'high',
      preferences: {},
      version: 9,
      rules: [
        {
          code: 'IND06',
          name: 'TLD',
          description: 'TLD',
          enabled: true,
          weight: 2,
          parameters: { tldCatalog: ['tk', 'zip'] },
        },
      ],
      allowlist: [
        {
          domain: 'example.com',
          listType: 'allowlist',
          includeSubdomains: true,
        },
      ],
      blocklist: [
        {
          domain: 'evil.test',
          listType: 'blocklist',
          includeSubdomains: false,
        },
      ],
    })
    expect(config.configVersion).toBe(9)
    expect(config.sensitivity).toBe('high')
    expect(config.tldCatalog).toEqual(['tk', 'zip'])
    expect(config.rules).toHaveLength(9)
    expect(config.rules.find((rule) => rule.code === 'IND06')?.weight).toBe(2)
    expect(config.allowlist[0]).toEqual({
      domain: 'example.com',
      listType: 'allow',
      includeSubdomains: true,
    })
    expect(config.blocklist[0]).toEqual({
      domain: 'evil.test',
      listType: 'block',
      includeSubdomains: false,
    })
  })
})
