import { ArrowUpRight, ChevronLeft, Mail, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { routes } from '@/config/routes'
import { supportEmail, supportTelegram } from '@/config/site'
import { useEmail } from '@/api/auth'

export default function Guide({ support = false }: { support?: boolean }) {
  const email = useEmail()
  return (
    <section className="flow guide">
      <Link to={email ? routes.orders : routes.catalog} className="back">
        <ChevronLeft size={18} aria-hidden="true" />
        {email ? 'Мои заказы' : 'К выбору карты'}
      </Link>
      {support ? (
        <>
          <h1>Помощь с покупкой</h1>
          <p>
            Если письмо не пришло, проверьте папку «Спам». Если кода там нет, напишите нам и укажите
            номер заказа или почту, с которой платили.
          </p>
          <div className="contacts">
            <a href={'https://t.me/' + supportTelegram}>
              <Send aria-hidden="true" size={20} />
              <span>
                <small>Telegram</small>@{supportTelegram}
              </span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
            <a href={'mailto:' + supportEmail}>
              <Mail aria-hidden="true" size={20} />
              <span>
                <small>Почта</small>
                {supportEmail}
              </span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
          </div>
          <p className="field-note">
            Не отправляйте пароль, код активации и данные банковской карты.
          </p>
          <div className="stack">
            <Link className="button" to={routes.support}>
              {email ? 'Мои обращения' : 'Войти и написать в поддержку'}
            </Link>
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
          <Link className="under" to={routes.help}>
            Не получается активировать
          </Link>
        </>
      )}
    </section>
  )
}
