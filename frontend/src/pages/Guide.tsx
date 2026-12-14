import { Link } from 'react-router-dom'
import { routes } from '@/config/routes'
import { supportEmail, supportTelegram } from '@/config/site'
import { useEmail } from '@/api/auth'

export default function Guide({ support = false }: { support?: boolean }) {
  const email = useEmail()
  return (
    <section className="guide">
      {support ? (
        <>
          <h1>Помощь с покупкой</h1>
          <p>
            Если письмо не пришло, проверьте папку «Спам» и историю заказов. Для обращения по
            покупке укажите номер заказа. Не отправляйте пароль и код карты.
          </p>
          <div className="actions">
            <Link className="button" to={routes.support}>
              {email ? 'Мои обращения' : 'Войти и написать в поддержку'}
            </Link>
            <a href={'https://t.me/' + supportTelegram}>Telegram</a>
            <a href={'mailto:' + supportEmail}>{supportEmail}</a>
          </div>
        </>
      ) : (
        <>
          <h1>Как активировать карту</h1>
          <p>
            Проверьте регион аккаунта Apple. Карта для США подойдёт только аккаунту с регионом
            «США».
          </p>
          <ol>
            <li>Скопируйте код из письма или из истории заказов.</li>
            <li>Откройте App Store на iPhone или iPad и нажмите на значок профиля.</li>
            <li>Выберите «Погасить подарочную карту или код», затем ручной ввод.</li>
            <li>Вставьте код и подтвердите. Проверьте баланс аккаунта.</li>
          </ol>
          <div className="actions">
            <Link to={routes.catalog} className="button">
              Выбрать карту
            </Link>
            <Link to={routes.help}>Не получается активировать</Link>
          </div>
        </>
      )}
    </section>
  )
}
