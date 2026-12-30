export default defineI18nConfig(() => ({
  legacy: false,
  locale: 'pl',
  messages: {
    en: {
      welcome: 'Welcome',
      login: 'Login',
      logout: 'Logout',
      loginTitle: 'Login to wallet',
      loginDescription: 'Use your keystore wallet to access app.',
      register: 'Create wallet',
      registerTitle: 'Create new keystore wallet',
      registerDescription: 'Copy below seed phrase, set strong password and download keystore file for future use',
      rememberedLogin: 'Login to existing account',
      rememberedLoginTitle: 'Login to wallet',
      rememberedLoginDescription: 'Provide a password for your account',
      withdrawAsset: 'Trade / secured asset to L1',
      depositAsset: 'L1 to trade / secured asset',
      depositTargetType: 'Convert to',
      tradeAsset: 'Trade asset',
      tradeAssetDescription: 'For swapping. It stays on your trade account and can not be sent to another address.',
      securedAsset: 'Secured asset',
      securedAssetDescription: 'A regular token on THORChain. It can be swapped, sent to another thor address and used in apps.',
      swap: 'Swap',
      swapTitle: 'Rune and synths swaps',
      swapDescription: 'Here you can swap your RUNE and synths.',
      receive: 'Receive',
      send: 'Send',
      sendTitle: '',
      sendDescription: 'Here you can transfer your assets',
      streamingSwap: 'Streaming swap',
      streamingSwapDescription: 'It is recommended to turn it on if you have large amount to swap',
      streamingSwapInterval: 'Streaming swap interval',
      streamingSwapIntervalDescription: 'Determine a speed of swap',
      estimateSwap: 'Estimate swap',
      priceLimit: {
        label: 'Price limit',
        description: 'If the price gets worse by more than this before the swap is made, your coins are refunded.',
        exceeded: 'The price has dropped below your limit, so nothing was sent. Estimate the swap again.',
        changed: 'The form was changed before the swap was sent, so nothing was sent. Estimate the swap again.',
        missing: 'THORChain did not confirm the price limit, so this swap can not be made. Try again.'
      },
      swapSummary: {
        expected: 'You should receive',
        expectedHint: 'After fees, at the current price',
        atLeast: 'At least',
        atLeastHint: 'Otherwise your coins are refunded, minus the network fee',
        atLeastInPartsHint: 'The swap can be made in parts. Coins from parts with a worse price are refunded, minus the network fee'
      },
      selectAsset: 'Select an asset',
      forgetWallet: 'Forget wallet',
      createWallet: 'Create new wallet',
      forgetWalletAndLogout: 'Forget wallet and logout',
      forgetWalletAndLogoutDescription: 'It removes all settings for current device and logs out.',
      password: 'Password',
      repeatPassword: 'Repeat password',
      passwordNotMatch: 'Password doesn\'t match',
      seedPhrase: 'Seed phrase',
      copySeed: 'Copy seed',
      submit: 'Submit',
      successSaveChains: 'Successfully saved chains',
      required: 'Required',
      wallet: 'Wallet',
      usdPrice: 'Price: {price}',
      savers: 'Savers',
      swaps: 'Swaps',
      general: 'General',
      saveAndReconnect: 'Save and reconnect wallets',
      chains: 'Chains',
      chainsSettings: 'Chain settings',
      selectChains: 'Select chains to display',
      chainsSettingsDescription: 'Here you can select the order of chains in wallet as well as disable not used ones.',
      settings: 'Settings',
      settingsTitle: 'Wallet settings',
      settingsDescription: 'You can share your wallet here to use it on mobile device',
      copyInfo: 'Url copied to clipboard',
      shareInfo: 'Shared successfully',
      share: 'Share',
      shareWallet: 'Share wallet',
      shareWalletDescription: 'Copy url and open it on other device easily.',
      importedWallet: 'Imported wallet',
      importedWalletTitle: 'Login to your imported wallet',
      importedWalletDescription: 'Please provide password to your imported wallet',
      refresh: 'Refresh',
      copyAddress: 'Copy address',
      destinationAddress: 'Destination address',
      memo: 'Memo',
      transactionSpeed: 'Transaction speed',
      fast: 'Fast',
      fastest: 'Fastest',
      slow: 'Slow',
      average: 'Average',
      successSent: 'Successfully sent',
      close: 'Close',
      scanQr: 'Scan QR code',
      downloadKeystore: 'Download keystore file',
      chooseKeystore: 'Choose keystore file',
      back: 'Back',
      transactions: 'Transactions',
      swapProgress: {
        statuses: {
          confirming: 'Swap sent',
          swapping: 'Swapping',
          success: 'Swap completed',
          refunded: 'Swap refunded',
          failed: 'Swap failed'
        },
        descriptions: {
          confirming: 'THORChain is waiting for your {asset}.',
          swapping: 'THORChain received your {asset}. {target} will be paid out to the address below.',
          success: '{target} was paid out to the address below.',
          refunded: 'The swap was not made and your {asset} was sent back.',
          failed: 'The swap was not made.'
        },
        steps: {
          sent: 'Transaction sent',
          received: 'Received by THORChain',
          paidOut: 'Swapped and paid out'
        },
        canLeave: 'This view updates by itself. You can also leave it, the swap will finish anyway.',
        reason: 'Reason: {reason}',
        newSwap: 'New swap'
      },
      transactionHistory: {
        filter: 'Show',
        usdValue: 'Value at the time of the transaction',
        filters: {
          all: 'All',
          swaps: 'Swaps',
          transfers: 'Sent and received',
          conversions: 'Trade / secured assets'
        },
        types: {
          sent: 'Sent',
          received: 'Received',
          swap: 'Swap',
          limitSwap: 'Limit order',
          refund: 'Refund',
          tradeDeposit: 'Deposit to trade account',
          tradeWithdraw: 'Withdrawal from trade account',
          securedDeposit: 'Deposit to secured asset',
          securedWithdraw: 'Withdrawal from secured asset',
          addLiquidity: 'Liquidity added',
          withdrawLiquidity: 'Liquidity withdrawn',
          runePoolDeposit: 'Deposit to RUNEPool',
          runePoolWithdraw: 'Withdrawal from RUNEPool',
          bond: 'Node bond',
          unbond: 'Node bond withdrawn',
          rebond: 'Node bond moved',
          tcyClaim: 'TCY claimed',
          tcyStake: 'TCY staked',
          tcyUnstake: 'TCY unstaked',
          thorname: 'THORName',
          switch: 'Token moved to THORChain',
          donate: 'Donation to a pool',
          contract: 'App contract',
          failed: 'Transaction',
          other: 'Other transaction'
        },
        statuses: {
          success: 'Completed',
          pending: 'In progress',
          refunded: 'Refunded',
          failed: 'Failed'
        },
        details: {
          status: 'Status',
          reason: 'Reason',
          contract: 'Contract',
          from: 'From',
          to: 'To',
          networkFee: 'Network fee',
          liquidityFee: 'Liquidity fee',
          slip: 'Price slip',
          affiliateFee: 'Affiliate fee',
          memo: 'Memo',
          hash: 'Transaction ID',
          outboundHash: 'Payout ID',
          block: 'THORChain block'
        },
        explorer: 'Open in explorer',
        copy: 'Copy',
        copied: 'Copied',
        error: 'Transactions could not be loaded',
        retry: 'Try again',
        empty: 'No THORChain transactions yet',
        emptyFilter: 'No transactions of this kind',
        pages: 'Pages of transactions',
        page: 'Page {page}',
        pageOf: 'Page {page} of {count}',
        previous: 'Previous',
        next: 'Next'
      },
      estimateWithdraw: 'Estimate withdraw',
      withdraw: 'Withdraw',
      estimateDeposit: 'Estimate deposit',
      depositToTradeAccount: 'Deposit to trade account',
      depositToSecuredAsset: 'Convert to secured asset',
      depositAssetAddressDescription: 'Deposit address (that should be your own thorchain address)',
      depositSecuredAssetAddressDescription: 'THORChain address which receives the secured asset',
      estimatedSwapDuration: 'Estimated swap duration',
      estimationValidUntil: 'Estimation valid until',
      affiliateFee: 'Affiliate fee',
      outboundFee: 'Outbound fee',
      assetTypeInfo: {
        question: 'What is the difference?',
        aboutTrade: 'What is a trade asset?',
        aboutSecured: 'What is a secured asset?',
        title: 'Trade or secured {ticker}?',
        description: 'Both are backed one for one by real {ticker} kept in THORChain vaults. The difference is what you can do with them.',
        trade: 'Like a balance on an exchange account: an entry next to your name, which you cannot hand to anyone else.',
        secured: 'Like a banknote backed by real {ticker}: a token in your own wallet, which you can pass on.',
        owned: 'You have {amount} {ticker}',
        goals: 'I want to…',
        goalSwap: 'swap it in seconds, without {chain} network fees',
        goalWithdraw: 'take real {ticker} back',
        goalSend: 'send it to someone',
        goalSwapToLayer1: 'swap it straight to regular coins',
        goalApps: 'use it in THORChain apps',
        yes: 'Yes',
        no: 'No',
        advice: 'Not sure? Choose secured: it does everything a trade asset does, and more.',
        convert: 'To change one into the other, swap it to RUNE first.',
        risk: 'Good to know: taking real {ticker} back costs a network fee, and THORChain can pause withdrawals of a coin for some time.',
        learnMore: 'Learn more:'
      },
      inactivePool: {
        short: 'Cannot be swapped now: inactive pool',
        title: '{ticker} cannot be swapped right now',
        description: 'Every swap uses a THORChain liquidity pool, and the {ticker} pool is currently inactive. Swapping will be possible again when THORChain activates the pool.'
      },
      thorchainStatus: {
        title: 'THORChain status',
        pausedNow: 'Paused now',
        allChains: 'All chains',
        workingNormally: 'Working normally',
        noOtherPauses: 'No other pauses',
        checkAgain: 'Check again',
        inactiveAssets: 'Assets that cannot be swapped',
        inactiveAssetsDescription: 'THORChain pools of these assets are inactive. You can still send or withdraw them.',
        payoutExplanation: 'Payouts are coins sent by THORChain to another chain: after a swap, a withdrawal or a refund. When they are paused, coins wait until THORChain resumes them.',
        refreshFailed: 'Could not refresh the status.',
        checkFailed: 'Could not check if THORChain accepts this deposit now, so nothing was sent. Try again later.',
        updatedAt: 'Checked at {time}',
        block: 'block {height}',
        short: {
          swap: 'Swaps paused on THORChain',
          working: 'Everything works',
          paused: 'Some actions are paused',
          unavailable: 'THORChain does not work now'
        },
        summary: {
          working: {
            title: 'THORChain works normally',
            description: 'Swaps, deposits and withdrawals are possible on all chains.'
          },
          partlyPaused: {
            title: 'Some actions are paused',
            description: 'THORChain has paused only what is listed below. Everything else works normally.'
          },
          swapsPaused: {
            title: 'All swaps are paused',
            description: 'THORChain has paused swaps on all chains. Try again later.'
          },
          stalled: {
            title: 'THORChain has stopped',
            description: 'It is not making new blocks, so no transaction will be processed until it starts again.'
          },
          unresponsive: {
            title: 'THORChain does not respond',
            description: 'No node could be reached, so nothing can be done now. Check your internet connection and refresh.'
          },
          unknown: {
            title: 'The status is not known',
            description: 'It could not be checked now. Refresh to try again.'
          }
        },
        actions: {
          swap: 'Swaps',
          securedSwap: 'Secured asset swaps',
          tradeSwap: 'Trade asset swaps',
          payout: 'Payouts',
          deposit: 'Deposits',
          securedDeposit: 'Secured asset deposits',
          tradeDeposit: 'Trade asset deposits',
          withdraw: 'Withdrawals',
          securedWithdraw: 'Secured asset withdrawals',
          tradeWithdraw: 'Trade asset withdrawals',
          memoless: 'Swaps from another wallet'
        },
        alerts: {
          swap: {
            title: '{ticker} swaps are paused',
            description: 'THORChain has paused swaps of all {network} assets, including trade and secured ones. Try again when it resumes them.',
            singleAsset: 'THORChain is not swapping this asset now. Try again when it resumes swaps.'
          },
          payout: {
            title: '{network} payouts are paused',
            description: 'You can continue, but THORChain is not sending coins to {network} now. A payout or a refund will arrive only after it resumes them.'
          },
          deposit: {
            title: 'This {ticker} deposit is paused',
            description: 'THORChain does not accept it from {network} now. Try again when it resumes deposits.'
          },
          withdraw: {
            title: 'This {ticker} withdrawal is paused',
            description: 'THORChain has paused it on {network}. Try again when it resumes withdrawals.'
          },
          memoless: {
            title: 'Swaps from another wallet are paused',
            description: 'THORChain has paused them for all coins. Do not send any coins now, try again later.'
          }
        }
      },
      memoless: {
        title: 'Swap from another wallet',
        link: 'Coins in another wallet? Swap them from there',
        description: 'Swap coins kept in any other wallet, without connecting it. You get an address and an exact amount to send, and THORChain does the rest.',
        info: {
          question: 'How does it work?',
          title: 'How does a swap from another wallet work?',
          description: 'Like a parcel locker: you leave instructions and get a number. Here the number is part of the amount you send.',
          steps: {
            note: {
              title: 'You leave instructions',
              description: 'Barba saves a note on THORChain: which coin you want, where to send it, and where to return your coins if the swap can not be done.'
            },
            number: {
              title: 'THORChain gives you a number',
              description: 'The note gets a 5-digit number, for example 20002. It works for one transfer and for about 6 hours.'
            },
            send: {
              title: 'You send an exact amount',
              description: 'You make a normal transfer from any wallet, without connecting it and without a memo. Your number is in the last 5 digits of the amount:'
            },
            swap: {
              title: 'THORChain does the rest',
              description: 'It reads the number from the amount, finds your note, swaps the coins and sends the result straight to your address.'
            }
          },
          example: '10 AVAX with the number 20002',
          whatIf: 'Good to know',
          questions: {
            cost: {
              question: 'What does it cost?',
              answer: 'Saving the note costs usually about 0.04 RUNE from this wallet. You see the fee before you confirm. The fees of the swap are already taken off the estimated result.'
            },
            wallets: {
              question: 'Which wallets can I send from?',
              answer: 'Any wallet of your own in which you can enter an exact amount. Do not send from an exchange, because its fee can change the amount, or from a smart contract wallet (for example Safe), because THORChain would not notice the coins.'
            },
            amount: {
              question: 'What if I send a different amount?',
              answer: 'Other last digits are another number. THORChain normally refunds such coins, but if somebody else is using that number, they go to a stranger.'
            },
            price: {
              question: 'What if the price changes?',
              answer: 'If you would get less than your price limit allows, the coins which were not swapped go back to your refund address, minus the network fee.'
            },
            late: {
              question: 'What if my coins arrive too late?',
              answer: 'The number expires and the swap is not done. THORChain normally refunds the coins to the address they came from. The time limit on the screen leaves a safe margin.'
            },
            unused: {
              question: 'What if I change my mind?',
              answer: 'Just do not send the coins. You lose only the fee for saving the note.'
            },
            closed: {
              question: 'Can I close this page?',
              answer: 'Yes, THORChain finishes the swap without it. Your swaps are saved in this browser until you forget the wallet.'
            },
            tokens: {
              question: 'Can I send tokens, for example USDC?',
              answer: 'No, only the main coins from the list. THORChain would not notice a token transfer, so the tokens would be lost. You can receive tokens.'
            }
          },
          advice: 'First time? Try a small amount.',
          adviceDescription: 'Copy the amount and the address with the buttons instead of typing them.',
          risk: 'Barba never has access to your other wallet or to the coins you send: they go straight to a THORChain vault. A transfer can not be cancelled once it is sent.',
          docs: 'Memoless swaps in THORChain documentation'
        },
        history: 'Your swaps from other wallets',
        from: 'You send from another wallet',
        to: 'You receive',
        network: 'Network: {network}',
        destinationDescription: 'Your {asset} will arrive here. Check it carefully, a swap can not be undone.',
        refundAddress: 'Refund address',
        refundDescription: 'Your own {asset} address, used when the swap can not be done. Do not use an exchange address.',
        youSend: 'You send',
        youSendHint: 'The exact amount is shown in the next step',
        registrationCost: 'Preparation fee',
        registrationCostHint: 'Paid now from this wallet, not returned if you do not send the coins',
        durationHint: 'Estimate of THORChain. Sending your coins and slow networks take extra time',
        runeMissing: 'You need about {cost} RUNE in this wallet to prepare the swap',
        register: 'Prepare swap',
        depositDescription: 'Open the wallet with your {asset} and send exactly this amount on the {network} network:',
        exactAmount: 'Exact amount',
        depositAddress: 'THORChain address on {network}',
        copyAmount: 'Copy amount',
        copied: 'Copied',
        qr: {
          label: 'What the QR code contains',
          types: {
            address: 'Address only',
            payment: 'Address and amount',
            metamask: 'MetaMask'
          },
          hints: {
            address: 'The code contains only the address. Enter the amount yourself.',
            payment: 'The code contains the address and the amount. Not every wallet reads the amount, so check that it is exactly {amount}.',
            metamask: 'Scan it from the home screen of the MetaMask app, not from its Send screen.'
          }
        },
        metaMask: {
          open: 'Open in MetaMask',
          amountHint: 'MetaMask rounds the amount on the screen. Tap it and check that it is exactly {amount}.',
          networkHint: 'The {network} network has to be added in MetaMask first.'
        },
        sendBefore: 'Send before {time}',
        sendBeforeDescription: 'Choose a normal or fast network fee. Coins which arrive too late are not swapped.',
        afterSending: 'Already sent? Do not send again. This page changes when THORChain confirms the coins, which can take from a minute to over an hour on slow networks.',
        output: 'Sent to you: {amount} {asset}',
        partlyRefunded: 'A part of your coins was refunded, because the price limit was reached.',
        track: 'Track on THORChain',
        differentDeposit: 'THORChain received {amount} {asset}, which is not the amount you were asked to send',
        differentDepositDescription: 'If you have not sent it, somebody else used your number. Do not send your coins, prepare a new swap.',
        depositStopped: {
          title: 'Deposits are stopped',
          description: 'THORChain is not making new blocks now. Coins sent now will wait until it starts again, so it is better to send them later.'
        },
        warnings: {
          title: 'Before you send',
          exactAmount: 'Send exactly this amount. The last 5 digits are your number: with other digits your coins can go to a stranger.',
          noExchange: 'Do not send from an exchange. Its fee can change the amount, and a refund would go to the exchange.',
          noContract: 'Do not send from a smart contract wallet (for example Safe). THORChain would not notice your coins.',
          once: 'Send only once. The number works for one transfer.'
        },
        status: {
          registering: 'Preparing',
          waiting: 'Waiting for coins',
          swapping: 'Swapping',
          done: 'Done',
          refunded: 'Refunded',
          expired: 'Expired',
          failed: 'Failed'
        },
        statusDescription: {
          registering: 'THORChain is preparing your number. It usually takes less than a minute.',
          waiting: 'Checking the details of your transfer...',
          swapping: 'THORChain received the coins and is swapping them.',
          done: 'The swap is finished.',
          refunded: 'The swap was not possible, so the coins were sent back minus the network fee.',
          expired: 'The number has expired. Do not send any coins, prepare a new swap. If you have already sent them, THORChain normally refunds them to the address they came from.',
          failed: 'THORChain did not save this swap. Do not send any coins, prepare a new swap.'
        },
        errors: {
          halted: 'THORChain has paused swaps from other wallets. Do not send any coins now, try again later.',
          chainHalted: 'The {details} chain is paused on THORChain. Do not send any coins now, try again later.',
          payoutsPaused: 'THORChain has paused sending coins out on the {details} chain, so your swap or refund would have to wait. Do not send any coins now, try again later.',
          invalidDestination: 'The destination address is not a correct {details} address',
          invalidRefund: 'The refund address is not a correct {details} address',
          amountTooLow: 'The amount is too low. Send at least {details}',
          addressTooLong: 'These addresses are too long for this swap. Use a shorter one, for example a bc1q address instead of bc1p',
          unexpectedMemo: 'THORChain returned a swap with different details, so it was stopped. Enter full addresses instead of names',
          quoteExpired: 'The estimate has expired, make a new one',
          notConfirmed: 'THORChain does not confirm this swap now. Do not send any coins until the details appear here',
          tooLate: 'It is too late to send the coins safely. Prepare a new swap',
          thornode: 'THORChain responded with an error: {details}'
        }
      },
      errors: {
        invalidPassword: 'Invalid password',
        keystoreCorrupted: 'Keystore file is corrupted',
        wrongKeystoreType: 'Wrong keystore file type. It should be "text/plain" or "application/json"'
      }
    },
    pl: {
      welcome: 'Witaj',
      login: 'Logowanie',
      logout: 'Wyloguj',
      loginTitle: 'Zaloguj się do portfela',
      loginDescription: 'Użyj pliku keystore aby zalogować się do aplikacji',
      register: 'Stwórz portfel',
      registerTitle: 'Stwórz nowy portfel keystore',
      registerDescription: 'Zapisz poniższą frazę w bezpiecznym miejscu a następnie wygeneruj plik keystore zabezpieczony hasłem',
      rememberedLogin: 'Logowanie do zapamiętanego portfela',
      rememberedLoginTitle: 'Zaloguj się do portfela',
      rememberedLoginDescription: 'Podaj hasło do zapamiętanego portfela',
      withdrawAsset: 'Trade / secured asset do L1',
      depositAsset: 'L1 na trade / secured asset',
      depositTargetType: 'Zamień na',
      tradeAsset: 'Trade asset',
      tradeAssetDescription: 'Do wymiany. Pozostaje na Twoim koncie tradingowym i nie można go wysłać na inny adres.',
      securedAsset: 'Secured asset',
      securedAssetDescription: 'Zwykły token w sieci THORChain. Można go wymieniać, wysłać na inny adres thor i używać w aplikacjach.',
      swap: 'Wymiana',
      swapTitle: 'Wymiana rune oraz tokenów syntetycznych',
      swapDescription: 'Używając poniższego formularza możesz wymienić RUNE i syntetyczne tokeny.',
      receive: 'Otrzymaj',
      send: 'Wyślij',
      sendTitle: '',
      sendDescription: 'Używając poniższego formularza możesz wysłać swoje tokeny',
      streamingSwap: 'Wymiana strumieniowa',
      streamingSwapDescription: 'Zalecamy włączenie tej opcji jeśli wymieniasz większe kwoty',
      streamingSwapInterval: 'Interwał wymian',
      streamingSwapIntervalDescription: 'Determinuje prędkość wykonania wymiany',
      estimateSwap: 'Podgląd wymiany',
      priceLimit: {
        label: 'Limit ceny',
        description: 'Jeśli cena pogorszy się bardziej, zanim dojdzie do wymiany, Twoje monety zostaną zwrócone.',
        exceeded: 'Cena spadła poniżej Twojego limitu, więc nic nie zostało wysłane. Zrób nowy podgląd wymiany.',
        changed: 'Formularz zmienił się przed wysłaniem wymiany, więc nic nie zostało wysłane. Zrób nowy podgląd wymiany.',
        missing: 'THORChain nie potwierdził limitu ceny, więc nie można wykonać tej wymiany. Spróbuj ponownie.'
      },
      swapSummary: {
        expected: 'Powinno do Ciebie trafić',
        expectedHint: 'Po odjęciu opłat, przy obecnej cenie',
        atLeast: 'Co najmniej',
        atLeastHint: 'W przeciwnym razie monety zostaną zwrócone, minus opłata sieciowa',
        atLeastInPartsHint: 'Wymiana może odbyć się w częściach. Monety z części z gorszą ceną zostaną zwrócone, minus opłata sieciowa'
      },
      selectAsset: 'Wybierz token',
      forgetWallet: 'Zapomnij portfel',
      createWallet: 'Stwórz nowy portfel',
      forgetWalletAndLogout: 'Zapomnij portfel i wylogouj',
      forgetWalletAndLogoutDescription: 'Usuwa wszystkie ustawienia z obecnego urządzenia i wylogowywuje użytkownika.',
      password: 'Hasło',
      repeatPassword: 'Powtórz hasło',
      passwordNotMatch: 'Hasła nie są identyczne',
      seedPhrase: 'Fraza seed',
      copySeed: 'Kopuj frazę seed',
      submit: 'Zapisz',
      successSaveChains: 'Zapisano sieci',
      required: 'Wymagane',
      wallet: 'Portfel',
      usdPrice: 'Cena: {price}',
      savers: 'Oszczędzanie',
      swaps: 'Wymiana',
      general: 'Ogólne',
      saveAndReconnect: 'Zapisz i połącz ponownie portfele',
      chains: 'Sieci',
      chainsSettings: 'Ustawienia sieci',
      selectChains: 'Wybierz sieci do wyświetlenia',
      chainsSettingsDescription: 'Możesz wybrać kolejność wyświetlania sieci blockchain oraz dezktywować nieużywane sieci.',
      settings: 'Ustawienia',
      settingsTitle: 'Ustawienia portfela',
      settingsDescription: 'Możesz udostępnić portfel aby otworzyć portfel na urządzeniu mobilnym',
      copyInfo: 'Link skopiowany do schowka',
      shareInfo: 'Udostępniono link',
      share: 'Udostępnij',
      shareWallet: 'Udostępnij portfel',
      shareWalletDescription: 'Kopiuje link który można otworzyć na innym urządzeniu aby udostępnić konto.',
      importedWallet: 'Zaimportowany protfel',
      importedWalletTitle: 'Logowanie do zaimportowanego portfela',
      importedWalletDescription: 'Proszę podaj hasło do swojego zaimportowanego portfela',
      refresh: 'Odśwież',
      copyAddress: 'Kopiuj adres',
      destinationAddress: 'Adres docelowy',
      memo: 'Memo',
      transactionSpeed: 'Prędkość transakcji',
      fast: 'Szybko',
      fastest: 'Najszybciej',
      slow: 'Wolno',
      average: 'Przeciętnie',
      successSent: 'Sukces wysyłania',
      close: 'Zamknij',
      scanQr: 'Zeskanuj kod QR',
      downloadKeystore: 'Pobierz plik keystore',
      chooseKeystore: 'Wybierz plik keystore',
      back: 'Wstecz',
      transactions: 'Transakcje',
      swapProgress: {
        statuses: {
          confirming: 'Wymiana wysłana',
          swapping: 'Wymiana w toku',
          success: 'Wymiana zakończona',
          refunded: 'Wymiana zwrócona',
          failed: 'Wymiana nieudana'
        },
        descriptions: {
          confirming: 'THORChain czeka na Twoje {asset}.',
          swapping: 'THORChain otrzymał Twoje {asset}. {target} zostanie wypłacone na adres poniżej.',
          success: 'Wypłacono {target} na adres poniżej.',
          refunded: 'Wymiana nie doszła do skutku, a {asset} wraca do Ciebie.',
          failed: 'Wymiana nie doszła do skutku.'
        },
        steps: {
          sent: 'Transakcja wysłana',
          received: 'Otrzymana przez THORChain',
          paidOut: 'Wymieniona i wypłacona'
        },
        canLeave: 'Ten widok odświeża się sam. Możesz go też opuścić, wymiana i tak się dokończy.',
        reason: 'Powód: {reason}',
        newSwap: 'Nowa wymiana'
      },
      transactionHistory: {
        filter: 'Pokaż',
        usdValue: 'Wartość w momencie transakcji',
        filters: {
          all: 'Wszystkie',
          swaps: 'Wymiany',
          transfers: 'Wysłane i otrzymane',
          conversions: 'Trade / secured asset'
        },
        types: {
          sent: 'Wysłano',
          received: 'Otrzymano',
          swap: 'Wymiana',
          limitSwap: 'Zlecenie z limitem ceny',
          refund: 'Zwrot',
          tradeDeposit: 'Wpłata na konto tradingowe',
          tradeWithdraw: 'Wypłata z konta tradingowego',
          securedDeposit: 'Wpłata na secured asset',
          securedWithdraw: 'Wypłata z secured asset',
          addLiquidity: 'Dodano płynność',
          withdrawLiquidity: 'Wypłacono płynność',
          runePoolDeposit: 'Wpłata do RUNEPool',
          runePoolWithdraw: 'Wypłata z RUNEPool',
          bond: 'Zastaw węzła',
          unbond: 'Wypłata zastawu węzła',
          rebond: 'Przeniesienie zastawu węzła',
          tcyClaim: 'Odebrano TCY',
          tcyStake: 'Stakowanie TCY',
          tcyUnstake: 'Koniec stakowania TCY',
          thorname: 'THORName',
          switch: 'Token przeniesiony na THORChain',
          donate: 'Darowizna dla puli',
          contract: 'Kontrakt aplikacji',
          failed: 'Transakcja',
          other: 'Inna transakcja'
        },
        statuses: {
          success: 'Zakończona',
          pending: 'W toku',
          refunded: 'Zwrócona',
          failed: 'Nieudana'
        },
        details: {
          status: 'Status',
          reason: 'Powód',
          contract: 'Kontrakt',
          from: 'Z adresu',
          to: 'Na adres',
          networkFee: 'Opłata sieciowa',
          liquidityFee: 'Opłata za płynność',
          slip: 'Poślizg ceny',
          affiliateFee: 'Opłata afiliacyjna',
          memo: 'Memo',
          hash: 'ID transakcji',
          outboundHash: 'ID wypłaty',
          block: 'Blok THORChain'
        },
        explorer: 'Otwórz w eksploratorze',
        copy: 'Kopiuj',
        copied: 'Skopiowano',
        error: 'Nie udało się pobrać transakcji',
        retry: 'Spróbuj ponownie',
        empty: 'Brak transakcji w sieci THORChain',
        emptyFilter: 'Brak transakcji tego rodzaju',
        pages: 'Strony transakcji',
        page: 'Strona {page}',
        pageOf: 'Strona {page} z {count}',
        previous: 'Poprzednia',
        next: 'Następna'
      },
      estimateWithdraw: 'Sprawdź wypłatę',
      withdraw: 'Wypłać',
      estimateDeposit: 'Sprawdź wpłatę',
      depositToTradeAccount: 'Wymień na trade asset',
      depositToSecuredAsset: 'Wymień na secured asset',
      depositAssetAddressDescription: 'Adres konta tradingowego (powinien to być Twój własny adres thorchain)',
      depositSecuredAssetAddressDescription: 'Adres thorchain, na który trafi secured asset',
      estimatedSwapDuration: 'Przybliżony czas trwania wymiany',
      estimationValidUntil: 'Estymacja wymiany ważna do',
      affiliateFee: 'Opłata afiliacyjna',
      outboundFee: 'Opłata sieci Thorchain',
      assetTypeInfo: {
        question: 'Czym się różnią?',
        aboutTrade: 'Czym jest trade asset?',
        aboutSecured: 'Czym jest secured asset?',
        title: '{ticker}: trade czy secured?',
        description: 'Oba mają pełne pokrycie w prawdziwym {ticker} w skarbcach THORChain. Różnią się tym, co możesz z nimi zrobić.',
        trade: 'Jak saldo na koncie giełdowym: zapis przy Twoim adresie, którego nie przekażesz nikomu innemu.',
        secured: 'Jak banknot z pokryciem w prawdziwym {ticker}: token w Twoim portfelu, który możesz przekazać dalej.',
        owned: 'Masz {amount} {ticker}',
        goals: 'Chcę…',
        goalSwap: 'wymienić w kilka sekund, bez opłat sieci {chain}',
        goalWithdraw: 'wypłacić prawdziwy {ticker}',
        goalSend: 'wysłać komuś',
        goalSwapToLayer1: 'wymienić od razu na zwykłe kryptowaluty',
        goalApps: 'używać w aplikacjach THORChain',
        yes: 'Tak',
        no: 'Nie',
        advice: 'Nie wiesz, co wybrać? Wybierz secured: potrafi wszystko to, co trade asset, i jeszcze więcej.',
        convert: 'Aby zamienić jeden na drugi, wymień go najpierw na RUNE.',
        risk: 'Warto wiedzieć: wypłata prawdziwego {ticker} kosztuje opłatę sieciową, a THORChain może na jakiś czas wstrzymać wypłaty danej monety.',
        learnMore: 'Dowiedz się więcej:'
      },
      inactivePool: {
        short: 'Wymiana niedostępna: nieaktywna pula',
        title: 'Nie można teraz wymienić {ticker}',
        description: 'Każda wymiana korzysta z puli płynności THORChain, a pula {ticker} jest obecnie nieaktywna. Wymiana będzie znów możliwa, gdy THORChain aktywuje pulę.'
      },
      thorchainStatus: {
        title: 'Status THORChain',
        pausedNow: 'Teraz wstrzymane',
        allChains: 'Wszystkie sieci',
        workingNormally: 'Działają normalnie',
        noOtherPauses: 'Bez innych wstrzymań',
        checkAgain: 'Sprawdź ponownie',
        inactiveAssets: 'Aktywa, których nie można wymienić',
        inactiveAssetsDescription: 'Pule THORChain tych aktywów są nieaktywne. Nadal możesz je wysłać lub wypłacić.',
        payoutExplanation: 'Wysyłka z THORChain to przekazanie monet do innej sieci: po wymianie, wypłacie lub przy zwrocie. Gdy jest wstrzymana, monety czekają, aż THORChain ją wznowi.',
        refreshFailed: 'Nie udało się odświeżyć statusu.',
        checkFailed: 'Nie udało się sprawdzić, czy THORChain przyjmuje teraz tę wpłatę, więc nic nie zostało wysłane. Spróbuj później.',
        updatedAt: 'Sprawdzono o {time}',
        block: 'blok {height}',
        short: {
          swap: 'Wymiana wstrzymana na THORChain',
          working: 'Wszystko działa',
          paused: 'Część operacji jest wstrzymana',
          unavailable: 'THORChain teraz nie działa'
        },
        summary: {
          working: {
            title: 'THORChain działa normalnie',
            description: 'Wymiany, wpłaty i wypłaty są możliwe we wszystkich sieciach.'
          },
          partlyPaused: {
            title: 'Część operacji jest wstrzymana',
            description: 'THORChain wstrzymał tylko to, co widać poniżej. Reszta działa normalnie.'
          },
          swapsPaused: {
            title: 'Wszystkie wymiany są wstrzymane',
            description: 'THORChain wstrzymał wymiany we wszystkich sieciach. Spróbuj później.'
          },
          stalled: {
            title: 'THORChain się zatrzymał',
            description: 'Nie tworzy nowych bloków, więc do czasu wznowienia żadna transakcja nie zostanie wykonana.'
          },
          unresponsive: {
            title: 'THORChain nie odpowiada',
            description: 'Nie udało się połączyć z żadnym węzłem, więc teraz nic nie da się zrobić. Sprawdź połączenie z internetem i odśwież.'
          },
          unknown: {
            title: 'Status nie jest znany',
            description: 'Nie udało się go teraz sprawdzić. Odśwież, aby spróbować ponownie.'
          }
        },
        actions: {
          swap: 'Wymiana',
          securedSwap: 'Wymiana secured asset',
          tradeSwap: 'Wymiana trade asset',
          payout: 'Wysyłka z THORChain',
          deposit: 'Wpłaty',
          securedDeposit: 'Wpłaty secured asset',
          tradeDeposit: 'Wpłaty trade asset',
          withdraw: 'Wypłaty',
          securedWithdraw: 'Wypłaty secured asset',
          tradeWithdraw: 'Wypłaty trade asset',
          memoless: 'Wymiana z innego portfela'
        },
        alerts: {
          swap: {
            title: 'Wymiana {ticker} jest wstrzymana',
            description: 'THORChain wstrzymał wymianę wszystkich aktywów sieci {network}, także typu trade i secured. Spróbuj ponownie, gdy ją wznowi.',
            singleAsset: 'THORChain nie wymienia teraz tego aktywa. Spróbuj ponownie, gdy wznowi wymianę.'
          },
          payout: {
            title: 'Wysyłka do sieci {network} jest wstrzymana',
            description: 'Możesz kontynuować, ale THORChain nie wysyła teraz monet do sieci {network}. Wypłata lub zwrot dotrze dopiero po wznowieniu wysyłki.'
          },
          deposit: {
            title: 'Ta wpłata {ticker} jest wstrzymana',
            description: 'THORChain nie przyjmuje jej teraz z sieci {network}. Spróbuj ponownie, gdy wznowi wpłaty.'
          },
          withdraw: {
            title: 'Ta wypłata {ticker} jest wstrzymana',
            description: 'THORChain wstrzymał ją w sieci {network}. Spróbuj ponownie, gdy wznowi wypłaty.'
          },
          memoless: {
            title: 'Wymiana z innego portfela jest wstrzymana',
            description: 'THORChain wstrzymał ją dla wszystkich monet. Nie wysyłaj teraz monet, spróbuj później.'
          }
        }
      },
      memoless: {
        title: 'Wymiana z innego portfela',
        link: 'Masz monety w innym portfelu? Wymień je stamtąd',
        description: 'Wymień monety z dowolnego innego portfela, bez łączenia go z aplikacją. Dostaniesz adres i dokładną kwotę do wysłania, a resztę zrobi THORChain.',
        info: {
          question: 'Jak to działa?',
          title: 'Jak działa wymiana z innego portfela?',
          description: 'Jak w paczkomacie: zostawiasz instrukcje i dostajesz numer. Tutaj numer jest częścią kwoty, którą wysyłasz.',
          steps: {
            note: {
              title: 'Zostawiasz instrukcje',
              description: 'Barba zapisuje w THORChain notatkę: jaką monetę chcesz otrzymać, gdzie ją wysłać i gdzie zwrócić Twoje monety, jeśli wymiana się nie uda.'
            },
            number: {
              title: 'THORChain daje Ci numer',
              description: 'Notatka dostaje 5-cyfrowy numer, na przykład 20002. Działa on dla jednego przelewu i przez około 6 godzin.'
            },
            send: {
              title: 'Wysyłasz dokładną kwotę',
              description: 'Robisz zwykły przelew z dowolnego portfela, bez łączenia go z aplikacją i bez memo. Twój numer to ostatnie 5 cyfr kwoty:'
            },
            swap: {
              title: 'THORChain robi resztę',
              description: 'Odczytuje numer z kwoty, znajduje Twoją notatkę, wymienia monety i wysyła wynik prosto na Twój adres.'
            }
          },
          example: '10 AVAX z numerem 20002',
          whatIf: 'Warto wiedzieć',
          questions: {
            cost: {
              question: 'Ile to kosztuje?',
              answer: 'Zapisanie notatki kosztuje zwykle około 0.04 RUNE z tego portfela. Opłatę widzisz przed potwierdzeniem. Opłaty za samą wymianę są już odjęte od szacowanego wyniku.'
            },
            wallets: {
              question: 'Z jakich portfeli mogę wysłać?',
              answer: 'Z każdego własnego portfela, w którym możesz wpisać dokładną kwotę. Nie wysyłaj z giełdy, bo jej opłata może zmienić kwotę, ani z portfela typu smart contract (na przykład Safe), bo THORChain nie zauważy monet.'
            },
            amount: {
              question: 'Co, jeśli wyślę inną kwotę?',
              answer: 'Inne ostatnie cyfry to inny numer. THORChain zwykle zwraca takie monety, ale jeśli ktoś inny używa tego numeru, trafią one do obcej osoby.'
            },
            price: {
              question: 'Co, jeśli zmieni się cena?',
              answer: 'Jeśli wynik byłby niższy, niż pozwala Twój limit ceny, niewymienione monety wracają na adres zwrotu, minus opłata sieciowa.'
            },
            late: {
              question: 'Co, jeśli monety dotrą za późno?',
              answer: 'Numer wygasa i wymiana się nie odbywa. THORChain zwykle zwraca monety na adres, z którego przyszły. Limit czasu na ekranie ma bezpieczny zapas.'
            },
            unused: {
              question: 'Co, jeśli zmienię zdanie?',
              answer: 'Po prostu nie wysyłaj monet. Tracisz tylko opłatę za zapisanie notatki.'
            },
            closed: {
              question: 'Czy mogę zamknąć tę stronę?',
              answer: 'Tak, THORChain dokończy wymianę bez niej. Twoje wymiany są zapisane w tej przeglądarce, dopóki nie zapomnisz portfela.'
            },
            tokens: {
              question: 'Czy mogę wysłać tokeny, na przykład USDC?',
              answer: 'Nie, tylko główne monety z listy. THORChain nie zauważy przelewu tokenów, więc przepadną. Tokeny możesz natomiast otrzymać.'
            }
          },
          advice: 'Pierwszy raz? Spróbuj z małą kwotą.',
          adviceDescription: 'Skopiuj kwotę i adres przyciskami zamiast je przepisywać.',
          risk: 'Barba nigdy nie ma dostępu do Twojego drugiego portfela ani do wysyłanych monet: trafiają one prosto do skarbca THORChain. Wysłanego przelewu nie można anulować.',
          docs: 'Wymiany bez memo w dokumentacji THORChain'
        },
        history: 'Twoje wymiany z innych portfeli',
        from: 'Wysyłasz z innego portfela',
        to: 'Otrzymujesz',
        network: 'Sieć: {network}',
        destinationDescription: 'Tutaj trafią Twoje {asset}. Sprawdź adres dokładnie, wymiany nie da się cofnąć.',
        refundAddress: 'Adres zwrotu',
        refundDescription: 'Twój własny adres {asset}, użyty gdy wymiana się nie uda. Nie podawaj adresu z giełdy.',
        youSend: 'Wysyłasz',
        youSendHint: 'Dokładną kwotę zobaczysz w następnym kroku',
        registrationCost: 'Opłata za przygotowanie',
        registrationCostHint: 'Płacisz teraz z tego portfela, opłata nie wraca, jeśli nie wyślesz monet',
        durationHint: 'Szacunek THORChain. Wysłanie monet i wolne sieci to dodatkowy czas',
        runeMissing: 'Aby przygotować wymianę, potrzebujesz w tym portfelu około {cost} RUNE',
        register: 'Przygotuj wymianę',
        depositDescription: 'Otwórz portfel, w którym masz {asset}, i wyślij dokładnie tę kwotę w sieci {network}:',
        exactAmount: 'Dokładna kwota',
        depositAddress: 'Adres THORChain w sieci {network}',
        copyAmount: 'Kopiuj kwotę',
        copied: 'Skopiowano',
        qr: {
          label: 'Zawartość kodu QR',
          types: {
            address: 'Tylko adres',
            payment: 'Adres i kwota',
            metamask: 'MetaMask'
          },
          hints: {
            address: 'Kod zawiera tylko adres. Kwotę wpisz samodzielnie.',
            payment: 'Kod zawiera adres i kwotę. Nie każdy portfel odczyta kwotę, więc sprawdź, czy wynosi dokładnie {amount}.',
            metamask: 'Zeskanuj go z ekranu głównego aplikacji MetaMask, a nie z ekranu wysyłania.'
          }
        },
        metaMask: {
          open: 'Otwórz w MetaMask',
          amountHint: 'MetaMask zaokrągla kwotę na ekranie. Dotknij jej i sprawdź, czy wynosi dokładnie {amount}.',
          networkHint: 'Sieć {network} musi być najpierw dodana w MetaMask.'
        },
        sendBefore: 'Wyślij przed {time}',
        sendBeforeDescription: 'Wybierz normalną lub szybką opłatę sieciową. Monety, które dotrą za późno, nie zostaną wymienione.',
        afterSending: 'Monety już wysłane? Nie wysyłaj ich ponownie. Ta strona zmieni się, gdy THORChain je potwierdzi, co trwa od minuty do ponad godziny w wolnych sieciach.',
        output: 'Wysłano do Ciebie: {amount} {asset}',
        partlyRefunded: 'Część monet została zwrócona, bo osiągnięto limit ceny.',
        track: 'Śledź w THORChain',
        differentDeposit: 'THORChain otrzymał {amount} {asset}, a to inna kwota niż ta, którą należało wysłać',
        differentDepositDescription: 'Jeśli ten przelew nie jest Twój, ktoś inny użył Twojego numeru. Nie wysyłaj monet, przygotuj nową wymianę.',
        depositStopped: {
          title: 'Wpłaty są zatrzymane',
          description: 'THORChain nie tworzy teraz nowych bloków. Monety wysłane teraz poczekają, aż wznowi pracę, więc lepiej wysłać je później.'
        },
        warnings: {
          title: 'Zanim wyślesz',
          exactAmount: 'Wyślij dokładnie tę kwotę. Ostatnie 5 cyfr to Twój numer: przy innych cyfrach monety mogą trafić do obcej osoby.',
          noExchange: 'Nie wysyłaj z giełdy. Jej opłata może zmienić kwotę, a zwrot trafiłby na giełdę.',
          noContract: 'Nie wysyłaj z portfela typu smart contract (na przykład Safe). THORChain nie zauważy Twoich monet.',
          once: 'Wyślij tylko raz. Numer działa dla jednego przelewu.'
        },
        status: {
          registering: 'Przygotowywanie',
          waiting: 'Czeka na monety',
          swapping: 'Wymiana w toku',
          done: 'Gotowe',
          refunded: 'Zwrócono',
          expired: 'Wygasła',
          failed: 'Nieudana'
        },
        statusDescription: {
          registering: 'THORChain przygotowuje Twój numer. Zwykle trwa to mniej niż minutę.',
          waiting: 'Sprawdzanie danych przelewu...',
          swapping: 'THORChain otrzymał monety i je wymienia.',
          done: 'Wymiana zakończona.',
          refunded: 'Wymiana nie była możliwa, więc monety zostały odesłane, minus opłata sieciowa.',
          expired: 'Numer wygasł. Nie wysyłaj monet, przygotuj nową wymianę. Jeśli monety zostały już wysłane, THORChain zwykle zwraca je na adres, z którego przyszły.',
          failed: 'THORChain nie zapisał tej wymiany. Nie wysyłaj monet, przygotuj nową wymianę.'
        },
        errors: {
          halted: 'THORChain wstrzymał wymiany z innych portfeli. Nie wysyłaj teraz monet, spróbuj później.',
          chainHalted: 'Sieć {details} jest wstrzymana w THORChain. Nie wysyłaj teraz monet, spróbuj później.',
          payoutsPaused: 'THORChain wstrzymał wypłaty w sieci {details}, więc wynik wymiany lub zwrot musiałby poczekać. Nie wysyłaj teraz monet, spróbuj później.',
          invalidDestination: 'Adres docelowy nie jest poprawnym adresem {details}',
          invalidRefund: 'Adres zwrotu nie jest poprawnym adresem {details}',
          amountTooLow: 'Kwota jest za niska. Wyślij co najmniej {details}',
          addressTooLong: 'Te adresy są za długie dla tej wymiany. Użyj krótszego, na przykład adresu bc1q zamiast bc1p',
          unexpectedMemo: 'THORChain zwrócił wymianę z innymi danymi, dlatego została zatrzymana. Wpisz pełne adresy zamiast nazw',
          quoteExpired: 'Podgląd wymiany wygasł, zrób nowy',
          notConfirmed: 'THORChain nie potwierdza teraz tej wymiany. Nie wysyłaj monet, dopóki nie pojawią się tu dane przelewu',
          tooLate: 'Jest za późno, aby bezpiecznie wysłać monety. Przygotuj nową wymianę',
          thornode: 'THORChain odpowiedział błędem: {details}'
        }
      },
      errors: {
        invalidPassword: 'Nieprawidłowe hasło',
        keystoreCorrupted: 'Plik keystore jest uszkodzony',
        wrongKeystoreType: 'Niewłaściwy typ pliku. Dozwolone typy to "text/plain" lub "application/json"'
      }
    }
  }
}));