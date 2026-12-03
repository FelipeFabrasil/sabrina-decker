import { useEffect, useState } from 'react'
import { api } from '../api'

const emptyForm = {
  name: '',
  description: '',
  durationMinutes: 60,
  price: '',
  active: true,
}

export default function ServicesPage() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setError('')
    try {
      setItems(await api.listServices())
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
      description: item.description || '',
      durationMinutes: item.durationMinutes,
      price: item.price ?? '',
      active: item.active,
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
      description: form.description || null,
      durationMinutes: Number(form.durationMinutes),
      price: form.price === '' ? null : Number(form.price),
      active: Boolean(form.active),
    }
    try {
      if (editingId) {
        await api.updateService(editingId, body)
      } else {
        await api.createService(body)
      }
      resetForm()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Excluir este serviço?')) return
    try {
      await api.deleteService(id)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <section className="panel">
        <h2>{editingId ? 'Editar serviço' : 'Novo serviço'}</h2>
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
              Duração (min)
              <input
                type="number"
                min="15"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                required
              />
            </label>
            <label>
              Preço (R$)
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </label>
            <label>
              Ativo
              <select
                value={form.active ? 'yes' : 'no'}
                onChange={(e) => setForm({ ...form, active: e.target.value === 'yes' })}
              >
                <option value="yes">Sim</option>
                <option value="no">Não</option>
              </select>
            </label>
          </div>
          <label>
            Descrição
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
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
        <h2>Serviços</h2>
        {loading ? <p className="muted">Carregando…</p> : null}
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Duração</th>
              <th>Preço</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                  {item.description ? <div className="muted">{item.description}</div> : null}
                </td>
                <td>{item.durationMinutes} min</td>
                <td>
                  {item.price != null
                    ? Number(item.price).toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      })
                    : '—'}
                </td>
                <td>
                  <span className={`badge ${item.active ? 'scheduled' : 'cancelled'}`}>
                    {item.active ? 'Ativo' : 'Inativo'}
                  </span>
                </td>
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
