import { useId, useState, type FormEvent } from 'react'
import { AlertCircle, Ban, CheckCircle2, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import type { DomainListKind } from '../../types'
import { useCreateDomain, useDeleteDomain, useDomains } from '../../api/hooks'
import { useToast } from '../../context/useToast'
import { Button, IconButton } from '../ui/Button'

interface DomainListEditorProps {
  kind: DomainListKind
  title: string
  description: string
  placeholder: string
}

export function DomainListEditor({
  kind,
  title,
  description,
  placeholder,
}: DomainListEditorProps) {
  const domainsQuery = useDomains(kind)
  const createDomain = useCreateDomain()
  const deleteDomain = useDeleteDomain()
  const { pushToast } = useToast()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const inputId = useId()
  const domains = domainsQuery.data ?? []
  const isAllow = kind === 'allowlist'

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const created = await createDomain.mutateAsync({
        domain: value.trim(),
        listType: kind,
        includeSubdomains: true,
      })
      setValue('')
      pushToast({
        title: isAllow ? 'Dominio permitido' : 'Dominio bloqueado',
        description: `${created.domain} se añadió a la lista persistente.`,
        tone: isAllow ? 'success' : 'warning',
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo añadir el dominio')
    }
  }

  const handleRemove = (id: string, domain: string) => {
    deleteDomain.mutate(id, {
      onSuccess: () => {
        pushToast({
          title: 'Dominio eliminado',
          description: `${domain} ya no forma parte de la lista.`,
          tone: 'info',
        })
      },
      onError: (caught) => {
        pushToast({
          title: 'No se pudo eliminar el dominio',
          description: caught.message,
          tone: 'error',
        })
      },
    })
  }

  return (
    <section className={isAllow ? 'domain-list domain-list--allow' : 'domain-list domain-list--block'}>
      <div className="domain-list__head">
        <span className="domain-list__icon">
          {isAllow ? <CheckCircle2 size={18} aria-hidden="true" /> : <Ban size={18} aria-hidden="true" />}
        </span>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <span className="domain-list__count">{domains.length}</span>
      </div>

      <form className="domain-form" onSubmit={(event) => void handleSubmit(event)}>
        <label htmlFor={inputId} className="sr-only">
          Añadir dominio a {title.toLowerCase()}
        </label>
        <input
          id={inputId}
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError('')
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          disabled={createDomain.isPending}
        />
        <Button
          type="submit"
          variant={isAllow ? 'primary' : 'danger'}
          size="sm"
          disabled={createDomain.isPending || value.trim() === ''}
        >
          {createDomain.isPending ? (
            <LoaderCircle size={15} className="spin" aria-hidden="true" />
          ) : (
            <Plus size={15} aria-hidden="true" />
          )}
          Añadir
        </Button>
      </form>

      {error ? (
        <p className="domain-form__error" id={`${inputId}-error`}>
          <AlertCircle size={14} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      {domainsQuery.isPending ? (
        <p className="domain-list__empty">Cargando dominios…</p>
      ) : domainsQuery.isError ? (
        <p className="domain-form__error">
          <AlertCircle size={14} aria-hidden="true" />
          {domainsQuery.error.message}
        </p>
      ) : domains.length === 0 ? (
        <p className="domain-list__empty">No hay dominios en esta lista.</p>
      ) : (
        <ul className="domain-list__items">
          {domains.map((domain) => (
            <li key={domain.id}>
              <span className="domain-list__dot" aria-hidden="true" />
              <span className="domain-list__domain">{domain.domain}</span>
              <IconButton
                label={`Eliminar ${domain.domain}`}
                className="domain-list__remove"
                onClick={() => handleRemove(domain.id, domain.domain)}
                disabled={deleteDomain.isPending}
              >
                <Trash2 size={15} aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <p className="domain-list__note">
        Las listas se guardan en la base de datos y la extensión las aplica al sincronizar.
      </p>
    </section>
  )
}
