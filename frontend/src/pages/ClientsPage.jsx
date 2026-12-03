import { useEffect, useState } from 'react'
import { api } from '../api'

const emptyForm = { name: '', phone: '', email: '', notes: '' }

export default function ClientsPage() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setError('')
    try {
      setItems(await api.listClients())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  function startEdit(item) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      phone: item.phone,
      email: item.email || '',
      notes: item.notes || '',
    })
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const body = {
      name: form.name,
      phone: form.phone,
      email: form.email || null,
      notes: form.notes || null,
    }
    try {
      if (editingId) {
        await api.updateClient(editingId, body)
      } else {
        await api.createClient(body)
      }
      resetForm()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Excluir este cliente?')) return
    try {
      await api.deleteClient(id)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <section className="panel">
        <h2>{editingId ? 'Editar cliente' : 'Novo cliente'}</h2>
        <form onSubmit={handleSubmit}>
          <div className="grid-form">
            <label>
              Nome
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
            <label>
              WhatsApp / telefone
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="11999998888"
                required
              />
            </label>
            <label>
              E-mail
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
          </div>
          <label>
            Observações
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </label>
          <div className="actions" style={{ marginTop: 12 }}>
            <button type="submit">{editingId ? 'Salvar' : 'Criar'}</button>
            {editingId ? (
              <button type="button" className="secondary" onClick={resetForm}>
                Cancelar edição
              </button>
            ) : null}
          </div>
        </form>
        {error ? <p className="error">{error}</p> : null}
      </section>

      <section className="panel">
        <h2>Clientes</h2>
        {loading ? <p className="muted">Carregando…</p> : null}
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Telefone</th>
              <th>E-mail</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                  {item.notes ? <div className="muted">{item.notes}</div> : null}
                </td>
                <td>{item.phone}</td>
                <td>{item.email || '—'}</td>
                <td>
                  <div className="actions">
                    <button type="button" className="secondary" onClick={() => startEdit(item)}>
                      Editar
                    </button>
                    <button type="button" className="danger" onClick={() => handleDelete(item.id)}>
                      Excluir
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
